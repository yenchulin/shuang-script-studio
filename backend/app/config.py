from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    database_url: str = "postgresql+psycopg://shuang:shuang@localhost:5432/shuang"

    # Auth: one shared password for the MVP. Empty = auth disabled.
    app_password: str = ""

    # LLM — models are managed in the UI (模型管理). These env vars only seed the
    # first profile on a fresh install so an existing .env keeps working.
    llm_provider: str = "mock"

    # OpenAI
    openai_api_key: str = ""
    openai_model: str = ""
    openai_base_url: str = ""  # optional, for OpenAI-compatible endpoints

    # Bedrock
    aws_region: str = "ap-northeast-1"
    # Model ID or inference profile ID/ARN enabled in your AWS account
    bedrock_model_id: str = ""
    llm_max_tokens: int = 4000
    llm_temperature: float = 0.8

    # S3 for product assets. Empty = asset upload disabled.
    s3_bucket: str = ""
    s3_prefix: str = "assets/"

    # Validation
    vo_chars_per_second: float = 4.5
    on_screen_text_max_chars: int = 16

    # Few-shot / feedback loop
    fewshot_approved_count: int = 3
    feedback_recent_rejections: int = 10

    cors_origins: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    return Settings()
