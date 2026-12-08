from dataclasses import dataclass

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.rag.loader import Page

_splitter = RecursiveCharacterTextSplitter(
    chunk_size=700, chunk_overlap=100, separators=["\n\n", "\n", ". ", " ", ""]
)


@dataclass
class Chunk:
    index: int
    page: int | None
    text: str


def chunk_pages(pages: list[Page]) -> list[Chunk]:
    chunks: list[Chunk] = []
    for page in pages:
        for piece in _splitter.split_text(page.text):
            piece = piece.strip()
            if len(piece) > 20:
                chunks.append(Chunk(index=len(chunks), page=page.page, text=piece))
    return chunks
