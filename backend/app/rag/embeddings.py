"""Embedding providers.

* OpenAI embeddings (text-embedding-3-small, 1536-d) when an API key is configured.
* A deterministic offline feature-hashing embedder otherwise, so the whole RAG pipeline (chunking,
  pgvector storage, cosine search) runs and is testable with no external service. It is lexical, so
  retrieval quality is lower than a real embedding model: use OpenAI for the real demo.
"""
import hashlib
import math
import re
from functools import lru_cache

from app.core.config import settings

_STOP = {
    "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "is", "are", "be", "by", "with", "at",
    "as", "it", "this", "that", "what", "how", "do", "does", "can", "i", "my", "me", "you", "your", "we",
    "will", "if", "from", "than", "there", "any", "which", "who", "when", "where",
}


def _stem(w: str) -> str:
    for suf in ("ations", "ation", "ings", "ing", "ies", "ied", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return re.sub(r"(.)\1$", r"\1", w[: -len(suf)].rstrip("e"))
    return w.rstrip("e") if len(w) > 4 else w


def _features(text: str) -> list[str]:
    words = [_stem(w) for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in _STOP]
    return words + [f"{a}_{b}" for a, b in zip(words, words[1:])]


class HashingEmbeddings:
    name = "offline-hash-v2"
    min_score = 0.10

    def __init__(self, dim: int):
        self.dim = dim

    def _embed(self, text: str) -> list[float]:
        vec = [0.0] * self.dim
        for f in _features(text):
            h = int.from_bytes(hashlib.blake2b(f.encode(), digest_size=8).digest(), "big")
            vec[h % self.dim] += 1.0
        vec = [1 + math.log(v) if v > 0 else 0.0 for v in vec]
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)


class OpenAIEmbeddingProvider:
    min_score = 0.22

    def __init__(self):
        from openai import OpenAI

        self.name = settings.embedding_model
        self._client = OpenAI(api_key=settings.openai_api_key)

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        response = self._client.embeddings.create(input=texts, model=self.name, dimensions=settings.embedding_dim)
        return [item.embedding for item in sorted(response.data, key=lambda item: item.index)]

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([text])[0]


@lru_cache
def get_embedder():
    if settings.use_openai:
        return OpenAIEmbeddingProvider()
    return HashingEmbeddings(settings.embedding_dim)
