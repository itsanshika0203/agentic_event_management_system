import logging
import time
import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api import auth, chat, dashboard, events, knowledge, registrations, users, venues
from app.core.config import BASE_DIR, settings
from app.core.logging import request_id_var, setup_logging
from app.db.session import engine
from app.services.common import ServiceError

setup_logging()
log = logging.getLogger("app")

app = FastAPI(title="Agentic AI Smart Event Management System", version="1.0.0")
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    token = request_id_var.set(rid)
    started = time.perf_counter()
    try:
        response = await call_next(request)
    finally:
        request_id_var.reset(token)
    ms = int((time.perf_counter() - started) * 1000)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Process-Time-ms"] = str(ms)
    log.info("%s %s -> %s (%dms)", request.method, request.url.path, response.status_code, ms)
    return response


@app.exception_handler(ServiceError)
async def service_error_handler(_: Request, exc: ServiceError):
    return JSONResponse({"detail": exc.message, "code": exc.code}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    msgs = [f"{'.'.join(str(p) for p in e['loc'][1:]) or 'body'}: {e['msg']}" for e in exc.errors()]
    return JSONResponse({"detail": "; ".join(msgs), "code": "validation"}, status_code=422)


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("Unhandled error")
    return JSONResponse({"detail": "Internal server error", "code": "internal"}, status_code=500)


@app.get("/api/health", tags=["system"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "llm_provider": "openai" if settings.use_openai else "offline",
            "embedding_model": settings.embedding_model_name,
            "app_timezone": settings.app_timezone}


for r in (auth, users, venues, events, registrations, chat, dashboard, knowledge):
    app.include_router(r.router)


# --- Serve the built React app (backend/static) so `python app.py` needs no Node.js -----------------
STATIC = BASE_DIR / "static"
if (STATIC / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=STATIC / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        candidate = (STATIC / full_path).resolve()
        if full_path and candidate.is_file() and STATIC.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(STATIC / "index.html")
