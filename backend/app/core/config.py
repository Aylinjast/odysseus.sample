"""Application configuration loaded from environment variables (.env)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Odysseus API"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./odysseus.db"
    frontend_origin: str = "http://localhost:3000"
    jwt_secret_key: str = "dev-secret-change-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days
    demo_otp_code: str = "123456"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
