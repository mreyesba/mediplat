import logging
import os
from dotenv import load_dotenv

# Every module that needs a config value imports it from here, so .env is
# guaranteed to be loaded before it's read, regardless of import order.
load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError(
        "SECRET_KEY environment variable is required. "
        "Set it in .env at the repo root (see .env.example)."
    )

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL environment variable is required. "
        "Set it in .env at the repo root (see .env.example)."
    )

# Off by default — flip on locally to log every SQL statement SQLAlchemy runs.
DEBUG = os.getenv("DEBUG", "False").strip().lower() in ("1", "true", "yes")

# "development" locally, "production" on the deployed backend — controls
# cookie security flags (see main.py), independent of the DEBUG SQL logging
# toggle above.
ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
IS_PRODUCTION = ENVIRONMENT == "production"

# Shared secret that must accompany any staff (non-patient) role at sign-up.
# Unset means staff sign-up is disabled — the safe default for a fresh deploy.
STAFF_SIGNUP_CODE = os.getenv("STAFF_SIGNUP_CODE", "").strip() or None

# Initialize the Python standard logging configuration framework.
# 'INFO' level ensures that debug-adjacent operational notes print to the shell.
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("backend_logger")

# Public URLs used by the MCP OAuth flow. The backend URL is what MCP clients
# connect to (the MCP endpoint is BACKEND_PUBLIC_URL + "/mcp", and it's the
# audience of MCP tokens); the frontend URL hosts the login page clients are
# sent to (FRONTEND_URL + "/oauth2.0/mcp").
BACKEND_PUBLIC_URL = os.getenv("BACKEND_PUBLIC_URL", "http://localhost:8000").strip().rstrip("/")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/")

# Comma-separated list of origins allowed to call this API with credentials.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]
