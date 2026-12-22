from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base, get_db
from config import CORS_ORIGINS
# Imported so its model classes register on Base.metadata before create_all
# runs below — without this import, create_all would create zero tables.
import models
from routes import account, auth, events, oauth, patients
from mcp_server import mcp

# Automatically build database tables on startup
Base.metadata.create_all(bind=engine)

# MCP ASGI app. It serves the MCP endpoint at /mcp plus its OAuth routes
# (/authorize, /token, /register, /revoke) and discovery documents
# (/.well-known/oauth-protected-resource/mcp, /.well-known/oauth-authorization-server).
# Clients look for those at the origin root, so the app is mounted at "/" below.
mcp_app = mcp.http_app(path="/mcp")

app = FastAPI(title="Local Dev Suite API", lifespan=mcp_app.lifespan)

# Explicit CORS isolation configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(account.router)
app.include_router(events.router)
app.include_router(patients.router)
app.include_router(oauth.router)

@app.get("/health")
def health_check():
    return {"status": "ok"}

# Must stay LAST: a root mount receives every path no route above matched,
# so anything registered after it would never be reached.
app.mount("/", mcp_app)
