"""Model profiles: turning DB rows into provider specs, resolving API keys, first-run setup."""

import os
import re
from functools import lru_cache

from dotenv import dotenv_values
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import get_settings
from .llm import LLMError, ModelSpec
from .models import ModelProfile

# Only env vars that look like API keys can be referenced from the UI, so a profile
# can't be pointed at e.g. POSTGRES_PASSWORD or APP_PASSWORD.
KEY_ENV_PATTERN = re.compile(r"^[A-Z][A-Z0-9_]*_API_KEY$")


def valid_key_env(name: str) -> bool:
    return name == "" or bool(KEY_ENV_PATTERN.match(name))


@lru_cache
def _dotenv() -> dict[str, str | None]:
    # When running uvicorn directly (not docker), .env is read by pydantic but not exported.
    return dotenv_values(".env")


def read_key(name: str) -> str:
    if not name or not valid_key_env(name):
        return ""
    return os.environ.get(name) or _dotenv().get(name) or ""


def spec_for(p: ModelProfile) -> ModelSpec:
    return ModelSpec(
        provider=p.provider,
        model=p.model,
        api_key=read_key(p.api_key_env),
        base_url=p.base_url,
        temperature=p.temperature,
        max_tokens=p.max_tokens,
    )


def default_profile(db: Session) -> ModelProfile:
    rows = db.execute(
        select(ModelProfile).where(ModelProfile.enabled.is_(True)).order_by(ModelProfile.id)
    ).scalars().all()
    if not rows:
        raise LLMError("沒有可用的模型，請到「模型」頁新增或啟用一個")
    return next((p for p in rows if p.is_default), rows[0])


def set_default(db: Session, profile: ModelProfile) -> None:
    for p in db.execute(select(ModelProfile).where(ModelProfile.is_default.is_(True))).scalars():
        p.is_default = False
    profile.is_default = True
    profile.enabled = True


def bootstrap(db: Session) -> None:
    """On a fresh install, create profiles from the old .env settings plus a mock profile."""
    if db.execute(select(ModelProfile.id).limit(1)).first():
        return
    s = get_settings()
    created: list[ModelProfile] = []
    if s.llm_provider == "openai" and s.openai_model:
        created.append(
            ModelProfile(
                name=f"OpenAI · {s.openai_model}",
                provider="openai",
                model=s.openai_model,
                base_url=s.openai_base_url,
                api_key_env="OPENAI_API_KEY",
                temperature=s.llm_temperature,
                max_tokens=s.llm_max_tokens,
            )
        )
    elif s.llm_provider == "bedrock" and s.bedrock_model_id:
        created.append(
            ModelProfile(
                name=f"Bedrock · {s.bedrock_model_id}",
                provider="bedrock",
                model=s.bedrock_model_id,
                base_url=s.aws_region,
                temperature=s.llm_temperature,
                max_tokens=s.llm_max_tokens,
            )
        )
    created.append(ModelProfile(name="Mock（測試用）", provider="mock", model="mock", notes="離線假資料，不花錢"))
    created[0].is_default = True
    db.add_all(created)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # another worker bootstrapped at the same moment
