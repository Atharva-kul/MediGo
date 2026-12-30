from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from urllib.parse import parse_qsl, quote, urlencode

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
ENV_FILE = BACKEND_DIR / ".env"


def normalize_postgres_url(raw_url: str) -> str:
    """
    Safely convert a Supabase PostgreSQL URI into a SQLAlchemy psycopg v3 URL.

    Handles unencoded special characters in passwords and enforces sslmode=require
    for remote Supabase hosts.
    """
    cleaned = raw_url.strip().strip('"').strip("'")
    if not cleaned:
        raise ValueError("SUPABASE_API environment variable is empty.")

    if "://" not in cleaned:
        raise ValueError("SUPABASE_API must be a valid PostgreSQL connection URI.")

    scheme, rest = cleaned.split("://", 1)
    if scheme not in ("postgres", "postgresql", "postgresql+psycopg", "postgresql+psycopg2"):
        raise ValueError(f"Unsupported database scheme: {scheme!r}")

    if "@" not in rest:
        raise ValueError("SUPABASE_API URI is missing host credentials separator '@'.")

    creds, host_and_path = rest.rsplit("@", 1)
    if ":" in creds:
        username, password = creds.split(":", 1)
        safe_creds = f"{quote(username, safe='%')}:{quote(password, safe='')}"
    else:
        safe_creds = quote(creds, safe="%")

    query_params: list[tuple[str, str]] = []
    if "?" in host_and_path:
        host_path, raw_query = host_and_path.split("?", 1)
        query_params = parse_qsl(raw_query, keep_blank_values=True)
    else:
        host_path = host_and_path

    param_keys = {k.lower() for k, _ in query_params}
    is_local = any(
        host_path.startswith(prefix)
        for prefix in ("localhost", "127.0.0.1", "[::1]")
    )
    if not is_local and "sslmode" not in param_keys:
        query_params.append(("sslmode", "require"))

    query_str = urlencode(query_params)
    base = f"postgresql+psycopg://{safe_creds}@{host_path}"
    return f"{base}?{query_str}" if query_str else base


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "MediGo API"
    app_version: str = "2.0.0"
    environment: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # Loaded strictly from environment / .env (never hardcoded)
    supabase_api: str = Field(..., alias="SUPABASE_API")
    jwt_secret_key: str = Field(..., alias="JWT_SECRET_KEY")
    jwt_refresh_secret_key: str = Field(..., alias="JWT_REFRESH_SECRET_KEY")
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    enrollment_token_expire_minutes: int = 15

    biometric_encryption_key: str = Field(..., alias="BIOMETRIC_ENCRYPTION_KEY")
    face_match_threshold: float = 0.72
    face_liveness_threshold: float = 0.65

    cors_origins: list[str] = ["*"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return list(json.loads(text))
            return [item.strip() for item in text.split(",") if item.strip()]
        if isinstance(value, list):
            return [str(item) for item in value]
        return ["*"]

    @property
    def sqlalchemy_database_uri(self) -> str:
        return normalize_postgres_url(self.supabase_api)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
