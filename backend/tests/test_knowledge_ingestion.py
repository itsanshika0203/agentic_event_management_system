import os
from pathlib import Path

import pytest

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import KnowledgeChunk
from app.rag.pipeline import ingest_file
from app.rag.retriever import search

POLICY_PATH = Path(__file__).resolve().parents[1] / "documents" / "cancellation_policy.pdf"


def test_bundled_policy_can_be_indexed_twice():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        document = ingest_file(db, POLICY_PATH)
        assert document.chunk_count > 0
        assert ingest_file(db, POLICY_PATH).id == document.id
        chunks = db.scalars(select(KnowledgeChunk).where(KnowledgeChunk.document_id == document.id)).all()
        assert len(chunks) == document.chunk_count
        assert chunks[0].page == 1
        assert len(chunks[0].embedding) == 1536


def test_pgvector_retrieves_source_document():
    url = os.environ.get("PGVECTOR_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set PGVECTOR_TEST_DATABASE_URL to a migrated disposable database")
    engine = create_engine(url)
    try:
        with Session(engine) as db:
            document = ingest_file(db, POLICY_PATH)
            source = db.scalar(select(KnowledgeChunk).where(KnowledgeChunk.document_id == document.id))
            results = search(db, source.content)
            assert results[0]["document"] == POLICY_PATH.name
            assert results[0]["page"] == source.page
    finally:
        engine.dispose()
