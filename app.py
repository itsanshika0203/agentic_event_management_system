#!/usr/bin/env python3
"""
One-command launcher:   python app.py

What it does
  1. installs Python dependencies if they are missing
  2. creates backend/.env from .env.example if needed
  3. makes sure the PostgreSQL database exists (needs a running PostgreSQL with pgvector)
  4. runs the Alembic migrations
  5. seeds demo data and indexes the policy PDFs (safe to repeat)
  6. serves the API and the website on http://localhost:8000

Options:  --port 8000   --host 127.0.0.1   --no-browser   --no-seed
"""
import argparse
import importlib
import os
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"

REQUIRED = ["fastapi", "uvicorn", "sqlalchemy", "alembic", "psycopg", "pgvector", "pydantic_settings",
            "jwt", "argon2", "langgraph", "langchain_openai", "langchain_text_splitters", "pypdf",
            "reportlab", "multipart", "email_validator"]

DB_HELP = """
Could not reach PostgreSQL ({err}).

You need PostgreSQL 16 (or 15/14) WITH the pgvector extension, running on localhost:5432
with user 'eventuser' / password 'eventpass' / database 'eventdb' (or edit backend/.env).

Easiest way (needs Docker):
  docker run -d --name eventdb -p 5432:5432 -e POSTGRES_USER=eventuser \\
      -e POSTGRES_PASSWORD=eventpass -e POSTGRES_DB=eventdb pgvector/pgvector:pg16
then run  python app.py  again.

Without Docker: install PostgreSQL + pgvector (Ubuntu: apt install postgresql postgresql-16-pgvector;
macOS: brew install postgresql pgvector), then create the user:
  sudo -u postgres psql -c "CREATE USER eventuser WITH PASSWORD 'eventpass' SUPERUSER;"
"""


def step(msg: str) -> None:
    print(f"\n==> {msg}", flush=True)


def ensure_dependencies() -> None:
    missing = []
    for mod in REQUIRED:
        try:
            importlib.import_module(mod)
        except ImportError:
            missing.append(mod)
    if not missing:
        return
    step(f"Installing Python packages (missing: {', '.join(missing[:4])}{'...' if len(missing) > 4 else ''})")
    code = subprocess.call([sys.executable, "-m", "pip", "install", "-r", str(BACKEND / "requirements.txt")])
    if code != 0:
        sys.exit("\npip install failed. Tip: create a virtual environment first:\n"
                 "  python -m venv .venv && .venv\\Scripts\\activate   (Windows)\n"
                 "  python -m venv .venv && source .venv/bin/activate  (macOS/Linux)\n"
                 "then run  python app.py  again.")


def ensure_env_file() -> None:
    env, example = BACKEND / ".env", BACKEND / ".env.example"
    if not env.exists() and example.exists():
        shutil.copy(example, env)
        print("Created backend/.env from .env.example")


def ensure_database() -> None:
    import psycopg
    from sqlalchemy.engine import make_url
    from app.core.config import settings

    url = make_url(settings.database_url)
    kwargs = dict(host=url.host or "localhost", port=url.port or 5432, user=url.username, password=url.password)
    try:
        psycopg.connect(dbname=url.database, connect_timeout=5, **kwargs).close()
        print(f"Database '{url.database}' is reachable.")
        return
    except psycopg.OperationalError as exc:
        if "does not exist" not in str(exc):
            sys.exit(DB_HELP.format(err=str(exc).strip().splitlines()[0]))
    # database missing: create it
    try:
        with psycopg.connect(dbname="postgres", autocommit=True, connect_timeout=5, **kwargs) as conn:
            conn.execute(f'CREATE DATABASE "{url.database}"')
        print(f"Created database '{url.database}'.")
    except psycopg.Error as exc:
        sys.exit(DB_HELP.format(err=str(exc).strip().splitlines()[0]))


def run_migrations() -> None:
    from alembic import command
    from alembic.config import Config

    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    try:
        command.upgrade(cfg, "head")
    except Exception as exc:  # most common cause: pgvector not installed
        text = str(exc)
        if "vector" in text.lower():
            sys.exit("\nMigration failed: the 'vector' extension is not available in your PostgreSQL.\n"
                     "Install pgvector (see instructions above) or use the pgvector/pgvector:pg16 Docker image.\n"
                     f"Details: {text.strip().splitlines()[-1]}")
        raise
    print("Database schema is up to date.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Agentic AI Smart Event Management System")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", 8000)))
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--no-seed", action="store_true")
    args = parser.parse_args()

    ensure_dependencies()
    ensure_env_file()
    os.chdir(BACKEND)
    sys.path.insert(0, str(BACKEND))  # so `import app` means backend/app, not this file

    from app.core.config import settings

    step("Checking PostgreSQL")
    ensure_database()
    step("Applying database migrations")
    run_migrations()
    if not args.no_seed:
        step("Seeding demo data and indexing policy documents")
        from app.scripts import seed
        seed.run()

    mode = "OpenAI" if settings.use_openai else "offline (no OPENAI_API_KEY set: rule-based assistant + local embeddings)"
    has_ui = (BACKEND / "static" / "index.html").exists()
    url = f"http://{'localhost' if args.host in ('127.0.0.1', '0.0.0.0') else args.host}:{args.port}"
    step(f"Starting server. AI mode: {mode}")
    print(f"    App:      {url}" if has_ui else "    (frontend not built: only the API is served)")
    print(f"    API docs: {url}/docs")
    print("    Admin:    admin@example.com / Admin@12345")
    print("    User:     user@example.com / User@12345\n    Press Ctrl+C to stop.\n", flush=True)

    if has_ui and not args.no_browser:
        threading.Thread(target=lambda: (time.sleep(2.5), webbrowser.open(url)), daemon=True).start()

    import uvicorn
    from app.main import app as fastapi_app

    uvicorn.run(fastapi_app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
