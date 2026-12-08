from dataclasses import dataclass
from pathlib import Path

from pypdf import PdfReader

SUPPORTED = {".pdf", ".txt", ".md"}


@dataclass
class Page:
    text: str
    page: int | None


def load_document(path: Path) -> list[Page]:
    """Extract text from a PDF / TXT / MD file. Raises ValueError if nothing can be extracted."""
    suffix = path.suffix.lower()
    if suffix not in SUPPORTED:
        raise ValueError(f"Unsupported file type '{suffix}'. Use PDF, TXT or MD.")
    if suffix == ".pdf":
        reader = PdfReader(str(path))
        pages = [Page((p.extract_text() or "").strip(), i + 1) for i, p in enumerate(reader.pages)]
    else:
        pages = [Page(path.read_text(encoding="utf-8", errors="ignore").strip(), None)]
    pages = [p for p in pages if p.text]
    if not pages:
        raise ValueError("No extractable text found in this document (scanned PDFs need OCR).")
    return pages
