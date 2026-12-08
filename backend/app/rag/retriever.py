from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import KnowledgeChunk, KnowledgeDocument
from app.rag.embeddings import get_embedder


def search(db: Session, query: str, k: int = 4, min_score: float | None = None) -> list[dict]:
    """Cosine-similarity search in pgvector. Only chunks made with the active embedding model are searched.
    Returns [] when nothing is similar enough, so callers never fabricate policy answers."""
    embedder = get_embedder()
    threshold = embedder.min_score if min_score is None else min_score
    qvec = embedder.embed_query(query)
    distance = KnowledgeChunk.embedding.cosine_distance(qvec)
    rows = db.execute(
        select(KnowledgeChunk, KnowledgeDocument, distance.label("distance"))
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .where(KnowledgeChunk.embedding_model == embedder.name)
        .order_by(distance).limit(k)
    ).all()
    results = []
    for chunk, doc, dist in rows:
        score = 1.0 - float(dist)
        if score >= threshold:
            results.append({
                "document": doc.filename, "title": doc.title, "page": chunk.page,
                "chunk_index": chunk.chunk_index, "score": round(score, 4), "content": chunk.content,
            })
    return results
