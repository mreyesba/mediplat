"""MCP server: tools over MediPlat data, behind OAuth (oauth_provider.py).

Every request to /mcp must carry a valid MCP token (FastMCP rejects the rest with
a 401 that starts the OAuth flow). On top of that each tool requires a scope
(what MCP tokens can carry is security.MCP_SCOPES), and the tools reuse the REST
routes' functions, so they return exactly what the logged-in user could see in
the web app: their own profile and their own events.
"""

from contextlib import contextmanager

from fastapi import HTTPException
from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from fastmcp.server.auth import require_scopes
from fastmcp.server.dependencies import get_access_token

import config
import models
from database import SessionLocal
from oauth_provider import MediplatOAuthProvider
from routes.events import EventResponse, get_events
from security import EVENTS_READ, PROFILE_READ


def _role_lookup(username: str) -> str | None:
    """Current role of a user, or None if they no longer exist."""
    with SessionLocal() as db:
        user = db.query(models.User).filter(models.User.username == username).first()
        if user is None:
            return None
        return user.role.value if user.role else None


oauth_provider = MediplatOAuthProvider(
    base_url=config.BACKEND_PUBLIC_URL,
    login_page_url=f"{config.FRONTEND_URL}/oauth2.0/mcp",
    role_lookup=_role_lookup,
)

mcp = FastMCP("MediPlat", auth=oauth_provider)


# --- helpers -----------------------------------------------------------------

def _current_username() -> str:
    """The user the request's token was issued to."""
    token = get_access_token()
    if token is None or not token.subject:
        raise ToolError("Not authenticated.")
    return token.subject


@contextmanager
def _db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def _as_tool_errors():
    """The reused route functions raise HTTPException; MCP clients need ToolError."""
    try:
        yield
    except HTTPException as exc:
        raise ToolError(str(exc.detail)) from exc


# --- tools -------------------------------------------------------------------

@mcp.tool
def status() -> dict:
    """Health check."""
    return {"status": "ok"}


@mcp.tool(auth=require_scopes(PROFILE_READ))
def get_my_profile() -> dict:
    """The logged-in user's profile: id, username, first name and role."""
    username = _current_username()
    with _db_session() as db:
        user = db.query(models.User).filter(models.User.username == username).first()
        if user is None:
            raise ToolError("User not found.")
        return user.profile()


@mcp.tool(auth=require_scopes(EVENTS_READ))
def list_my_events() -> list[dict]:
    """Calendar events created by the logged-in user."""
    username = _current_username()
    with _db_session() as db, _as_tool_errors():
        events = get_events(current_user=username, db=db)
        return [
            EventResponse.model_validate(e, from_attributes=True).model_dump(mode="json")
            for e in events
        ]

