from pathlib import Path

from app.rag import retriever
from app.rag.chunker import chunk_pages
from app.rag.loader import load_document


def test_loader_and_chunker_read_pdf(tmp_path):
    from app.scripts.generate_documents import generate
    path = generate(tmp_path)[2]  # cancellation_policy.pdf
    pages = load_document(path)
    assert pages and "cancel" in pages[0].text.lower()
    chunks = chunk_pages(pages)
    assert chunks and all(len(c.text) <= 760 for c in chunks)


def test_retrieval_finds_right_document(db):
    r = retriever.search(db, "What is the cancellation policy?")
    assert r and r[0]["document"] == "cancellation_policy.pdf"
    r = retriever.search(db, "Is the venue shared between two events at once?")
    # the offline hashing embedder is lexical, so check the top 3 (a real embedding model ranks this first)
    assert "venue_policy.pdf" in [x["document"] for x in r[:3]]


def test_unrelated_question_returns_nothing(db):
    assert retriever.search(db, "what is the weather on mars") == []


def test_upload_requires_admin_and_validates_type(client, admin_h, user_h):
    files = {"file": ("notes.txt", b"Parking is free for all attendees on weekends.", "text/plain")}
    assert client.post("/api/knowledge/documents", files=files, headers=user_h).status_code == 403
    r = client.post("/api/knowledge/documents", files=files, headers=admin_h)
    assert r.status_code == 201 and r.json()["chunk_count"] >= 1
    bad = {"file": ("x.exe", b"MZ", "application/octet-stream")}
    assert client.post("/api/knowledge/documents", files=bad, headers=admin_h).status_code == 422
    hits = client.post("/api/knowledge/search", json={"query": "is parking free"}, headers=admin_h).json()
    assert hits and hits[0]["document"] == "notes.txt"
    doc_id = r.json()["id"]
    assert client.delete(f"/api/knowledge/documents/{doc_id}", headers=admin_h).status_code == 204
    Path(__import__("app.core.config", fromlist=["settings"]).settings.documents_path / "notes.txt").unlink(missing_ok=True)
