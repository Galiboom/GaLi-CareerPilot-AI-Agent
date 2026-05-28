from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "GaLi CareerPilot"
    database_url: str = "sqlite:///./careerpilot.db"
    jwt_secret: str = "change-me-before-production"
    access_token_expire_minutes: int = 60 * 24 * 30
    openai_compatible_base_url: str = "https://api.deepseek.com"
    openai_compatible_api_key: str = ""
    openai_compatible_model: str = "deepseek-chat"
    allow_demo_fallback: bool = True
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_resume_chars: int = 24000
    max_jd_chars: int = 16000

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
