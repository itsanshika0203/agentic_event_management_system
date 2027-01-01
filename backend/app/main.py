import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api import auth, chat, dashboard, events, observability, registrations, users, venues
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import install_error_handlers
from app.core.security import hash_password
from app.models import Role, User


def _configure_agent_logging() -> None:
    """uvicorn only configures its own loggers, so INFO lines from the agent
    (agent_latency, agent_tool_call) and the guardrails would be dropped."""
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(levelname)s:     %(name)s %(message)s"))
    for name in ("agent", "guardrails"):
        logger = logging.getLogger(name)
        if not logger.handlers:
            logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False


_configure_agent_logging()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Apply schema changes with alembic upgrade head before starting the API.
    if settings.seed_admin_password:
        with SessionLocal() as db:
            email = settings.seed_admin_email.strip().lower()
            admin = db.scalar(select(User).where(User.email == email))
            if admin is None:
                db.add(User(name="Admin", email=email, password_hash=hash_password(settings.seed_admin_password), role=Role.ADMIN))
                db.commit()
    # Build the agent (and load NeMo Guardrails) at startup, not on the first chat request.
    chat.get_agent_runner()
    yield


app = FastAPI(title="Smart Event Management API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
install_error_handlers(app)
app.include_router(auth.router, prefix="/api")
app.include_router(registrations.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(observability.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(events.router, prefix="/api")
app.include_router(venues.router, prefix="/api")
app.include_router(chat.router)


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}
