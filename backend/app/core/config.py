from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = f"sqlite:///{(Path(__file__).resolve().parents[2] / 'processtwin.db').as_posix()}"
    gemini_api_key: str = ""
    openai_api_key: str = ""
    llm_provider: str = "auto"
    default_sla_threshold_hours: float = 240.0  # 10 days
    sample_data_path: str = str(Path(__file__).resolve().parents[3] / "data" / "sample_procurement_p2p.csv")
    minio_endpoint: str = ""
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"


settings = Settings()
