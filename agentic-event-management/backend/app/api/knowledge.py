import shutil
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.config import settings
from app.db.session import get_db
from app.models import KnowledgeDocument, User
from app.rag import pipeline, retriever
from app.rag.loader import SUPPORTED

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])
MAX_BYTES = 10 * 1024 * 1024


class DocOut(BaseModel):
    id: int
    filename: str
    title: str
    chunk_count: int
    embedding_model: str

    model_config = {"from_attributes": True}


@router.get("/documents", response_model=list[DocOut])
def documents(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list(db.scalars(select(KnowledgeDocument).order_by(KnowledgeDocument.filename)))


@router.post("/documents", response_model=DocOut, status_code=201)
def upload(file: UploadFile, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    name = Path(file.filename or "").name
    if Path(name).suffix.lower() not in SUPPORTED:
        raise HTTPException(422, "Only PDF, TXT and MD files are supported")
    target_dir = settings.documents_path
    target_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(delete=False, suffix=Path(name).suffix, dir=target_dir) as tmp:
        shutil.copyfileobj(file.file, tmp)
        tmp_path = Path(tmp.name)
    if tmp_path.stat().st_size > MAX_BYTES:
        tmp_path.unlink()
        raise HTTPException(413, "File too large (max 10 MB)")
    final_path = target_dir / name
    tmp_path.replace(final_path)
    try:
        return pipeline.ingest_file(db, final_path, uploaded_by=admin.id, force=True)
    except ValueError as exc:
        final_path.unlink(missing_ok=True)
        raise HTTPException(422, str(exc))


@router.delete("/documents/{doc_id}", status_code=204)
def delete(doc_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    if not pipeline.delete_document(db, doc_id):
        raise HTTPException(404, "Document not found")


class SearchIn(BaseModel):
    query: str
    k: int = 4


@router.post("/search")
def search(body: SearchIn, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Debug endpoint for admins: what would the agent retrieve for this question?"""
    return retriever.search(db, body.query, k=body.k)
