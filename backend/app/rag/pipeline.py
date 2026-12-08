"""Ingestion pipeline: load -> extract -> chunk -> embed -> store in PostgreSQL/pgvector."""
import hashlib
import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import KnowledgeChunk, KnowledgeDocument
from app.rag.chunker import chunk_pages
from app.rag.embeddings import get_embedder
from app.rag.loader import SUPPORTED, load_document

log = logging.getLogger(__name__)


def _title(filename: str) -> str:
    return Path(filename).stem.replace("_", " ").title()


def ingest_file(db: Session, path: Path, uploaded_by: int | None = None, force: bool = False) -> KnowledgeDocument:
    embedder = get_embedder()
    content_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    existing = db.scalar(select(KnowledgeDocument).where(KnowledgeDocument.filename == path.name))
    if existing and not force and existing.content_hash == content_hash and existing.embedding_model == embedder.name:
        return existing

    pages = load_document(path)
    chunks = chunk_pages(pages)
    vectors = embedder.embed_documents([c.text for c in chunks])
    if len(vectors) != len(chunks):
        raise ValueError("The embedding provider returned an unexpected number of vectors")

    if existing:
        db.delete(existing)
        db.flush()
    doc = KnowledgeDocument(
        filename=path.name, title=_title(path.name), content_hash=content_hash,
        chunk_count=len(chunks), embedding_model=embedder.name, uploaded_by=uploaded_by,
    )
    db.add(doc)
    db.flush()
    db.add_all([
        KnowledgeChunk(document_id=doc.id, chunk_index=c.index, page=c.page, content=c.text,
                       embedding_model=embedder.name, embedding=v)
        for c, v in zip(chunks, vectors)
    ])
    db.commit()
    log.info("Ingested %s (%d chunks, model=%s)", path.name, len(chunks), embedder.name)
    return doc


def ingest_directory(db: Session, directory: Path, force: bool = False) -> list[KnowledgeDocument]:
    docs = []
    for path in sorted(directory.iterdir()):
        if path.suffix.lower() in SUPPORTED:
            docs.append(ingest_file(db, path, force=force))
    return docs


def delete_document(db: Session, doc_id: int) -> bool:
    doc = db.get(KnowledgeDocument, doc_id)
    if not doc:
        return False
    db.delete(doc)
    db.commit()
    return True
