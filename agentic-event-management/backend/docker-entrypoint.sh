#!/bin/sh
set -e
echo "Running migrations..."
alembic upgrade head
echo "Seeding demo data and indexing policy documents (idempotent)..."
python -m app.scripts.seed
echo "Starting API..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
