import enum
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status, Request
from fastapi.security import SecurityScopes
import jwt
import bcrypt
from config import SECRET_KEY

ALGORITHM = "HS256"

# Scopes — what a token is allowed to do. Routes declare the scopes they need
# with Security(get_current_user, scopes=[...]); a token must carry all of them.
PROFILE_READ = "profile:read"
EVENTS_READ = "events:read"
EVENTS_WRITE = "events:write"
PATIENTS_READ = "patients:read"
PATIENTS_WRITE = "patients:write"

ALL_SCOPES = {PROFILE_READ, EVENTS_READ, EVENTS_WRITE, PATIENTS_READ, PATIENTS_WRITE}

# What MCP clients (oauth_provider.py) may ever be granted: profile and calendar
# only. Patient records are deliberately kept out of MCP for now.
MCP_SCOPES = frozenset({PROFILE_READ, EVENTS_READ, EVENTS_WRITE})

# What each role may ever do (role values from models.UserRole).
# Patient records stay staff-only; route-level role checks still apply on top.
_STAFF_SCOPES = frozenset(ALL_SCOPES)
_PATIENT_SCOPES = frozenset({PROFILE_READ, EVENTS_READ, EVENTS_WRITE})

ROLE_SCOPES = {
    "patient": _PATIENT_SCOPES,
    "provider": _STAFF_SCOPES,
    "front_desk": _STAFF_SCOPES,
    "clinic_admin": _STAFF_SCOPES,
}

class TokenPurpose(str, enum.Enum):
    """What a token was issued for. Stored in the token and checked on use, so
    a token issued for one purpose can't be replayed for another."""
    WEB = "web"   # browser session cookie
    MCP = "mcp"   # Bearer token for the MCP server

# The most each purpose may ever do, whatever the role.
PURPOSE_SCOPES = {
    TokenPurpose.WEB: frozenset(ALL_SCOPES),
    TokenPurpose.MCP: MCP_SCOPES,
}

def scopes_for(role: str | None, purpose: TokenPurpose) -> set[str]:
    """Scopes a token gets: what the role allows AND what the purpose allows.
    Unknown role or purpose -> no scopes (fail closed)."""
    role_scopes = ROLE_SCOPES.get(role, frozenset())
    purpose_scopes = PURPOSE_SCOPES.get(purpose, frozenset())
    return set(role_scopes & purpose_scopes)

def hash_password(plain_password: str) -> str:
    """
    Converts plain text to a secure hash. 
    Bcrypt automatically generates a unique salt and embeds it in the output.
    """
    # Convert string to bytes
    password_bytes = plain_password.encode('utf-8')

    # Generate salt and compute hash
    salt = bcrypt.gensalt()
    hashed_bytes = bcrypt.hashpw(password_bytes, salt)

    # Convert back to a string to store cleanly in SQLite
    return hashed_bytes.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Compares a plain password against the stored database hash.
    It extracts the salt from the hash automatically to verify a match.
    """
    password_bytes = plain_password.encode('utf-8')

    hashed_bytes = hashed_password.encode('utf-8')

    return bcrypt.checkpw(password_bytes, hashed_bytes)

# Claims create_access_token sets itself; extra_claims may not override them
_RESERVED_CLAIMS = {"sub", "scope", "purpose", "exp", "aud"}

def create_access_token(
    username: str,
    scopes: set[str] | list[str],
    purpose: TokenPurpose,
    expires_delta: timedelta = timedelta(hours=8),
    audience: str | None = None,
    extra_claims: dict | None = None,
) -> str:
    """Generates a signed JWT with the username, its purpose and the scopes it grants.

    audience: the resource the token is for ("aud"). MCP tokens set it to the MCP
    server's URL, so a token minted for one server can't be replayed at another.
    """
    purpose = TokenPurpose(purpose)
    unknown = set(scopes) - ALL_SCOPES
    if unknown:
        raise ValueError(f"Unknown scopes: {sorted(unknown)}")

    # Never issue more than the purpose allows, even if a caller asks for it
    excess = set(scopes) - PURPOSE_SCOPES[purpose]
    if excess:
        raise ValueError(f"Scopes {sorted(excess)} not allowed for {purpose.value} tokens")

    expire = datetime.now(timezone.utc) + expires_delta

    to_encode = {
        "sub": username,
        # OAuth convention: one space-separated string
        "scope": " ".join(sorted(set(scopes))),
        "purpose": purpose.value,
        "exp": int(expire.timestamp())
    }

    if audience is not None:
        to_encode["aud"] = audience

    if extra_claims:
        clash = _RESERVED_CLAIMS & set(extra_claims)
        if clash:
            raise ValueError(f"extra_claims may not set {sorted(clash)}")
        to_encode.update(extra_claims)

    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

    return encoded_jwt

def decode_access_token(
    token: str,
    purpose: TokenPurpose,
    audience: str | None = None,
) -> dict | None:
    """Decodes a JWT issued for `purpose` (and `audience`, if given).
    Returns its claims, with "scopes" as a set, or None if invalid.

    Tokens without "scope"/"purpose" claims (issued before scopes existed) are
    rejected, so old sessions simply have to log in again. A token with an "aud"
    is only accepted when the caller names that audience, so MCP tokens never
    pass the browser cookie check.
    """
    purpose = TokenPurpose(purpose)
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            audience=audience,
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError:
        return None

    username = payload.get("sub")
    scope = payload.get("scope")

    if not isinstance(username, str) or not isinstance(scope, str):
        return None

    if payload.get("purpose") != purpose.value:
        return None

    # Defense in depth: drop anything the purpose doesn't allow
    payload["scopes"] = set(scope.split()) & PURPOSE_SCOPES[purpose]
    return payload

def verify_access_token(
    token: str,
    purpose: TokenPurpose,
    audience: str | None = None,
) -> tuple[str, set[str]] | None:
    """Decodes a JWT issued for `purpose`. Returns (username, scopes) if valid,
    otherwise None."""
    payload = decode_access_token(token, purpose, audience)
    if payload is None:
        return None
    return payload["sub"], payload["scopes"]

# Secure cookie validation
    
def authenticate_token(
    token: str | None,
    required_scopes: list[str] | set[str],
    purpose: TokenPurpose,
) -> str:
    """Shared check for every way in (cookie, MCP Bearer header): the token must
    be valid, issued for `purpose`, and carry every required scope.
    Returns the username or raises 401/403."""
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated"
        )

    verified = verify_access_token(token, purpose)

    if verified is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid"
        )

    username, token_scopes = verified

    missing = set(required_scopes) - token_scopes
    if missing:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions"
        )

    return username

def get_current_user(security_scopes: SecurityScopes, request: Request) -> str:
    """Validates the browser session cookie and the scopes the route (and its
    dependency chain) asked for.

    Use Depends(get_current_user) for "any logged-in user", or
    Security(get_current_user, scopes=[...]) to also require scopes.
    """
    return authenticate_token(
        request.cookies.get("access_token"),
        security_scopes.scopes,
        TokenPurpose.WEB,
    )
