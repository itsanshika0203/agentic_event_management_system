from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://smartevent:smartevent_dev_password@localhost:5432/smartevent"
    jwt_secret: str = "change-me-to-a-long-random-secret-in-production"
    jwt_expire_minutes: int = 60
    cors_origins: str = "http://localhost:3000"
    seed_admin_email: str = "admin@example.com"
    seed_admin_password: str | None = None
    openrouter_api_key: str = ""
    openrouter_model: str = "openai/gpt-4o-mini"
    llm_timeout_s: float = 30
    agent_max_steps: int = 6
    tool_max_retries: int = 2
    tool_retry_backoff_s: float = 0.3
    guardrails_enabled: bool = True
    guardrails_fail_open: bool = False  # False: if a rail crashes, block the message
    use_stub_services: bool = False
    openai_api_key: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: Literal[1536] = 1536

    @property
    def use_openai(self) -> bool:
        return bool(self.openai_api_key)

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()


def get_settings() -> Settings:
    return settings
