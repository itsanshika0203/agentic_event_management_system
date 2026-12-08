from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    database_url: str = "postgresql+psycopg://eventuser:eventpass@localhost:5432/eventdb"

    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    llm_provider: str = "auto"  # auto | openai | offline
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536

    app_timezone: str = "Asia/Kolkata"
    documents_dir: str = "documents"

    seed_admin_email: str = "admin@example.com"
    seed_admin_password: str = "Admin@12345"
    seed_user_email: str = "user@example.com"
    seed_user_password: str = "User@12345"

    agent_max_steps: int = 8

    @property
    def use_openai(self) -> bool:
        if self.llm_provider == "openai":
            return True
        if self.llm_provider == "offline":
            return False
        return bool(self.openai_api_key)

    @property
    def embedding_model_name(self) -> str:
        return self.embedding_model if self.use_openai else "offline-hash-v2"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def documents_path(self) -> Path:
        p = Path(self.documents_dir)
        return p if p.is_absolute() else BASE_DIR / p


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
