from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

# JSONB on PostgreSQL, plain JSON elsewhere (tests run on SQLite)
JSONType = JSON().with_variant(JSONB(), "postgresql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ScriptStatus:
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPORTED = "exported"

    ALL = (IN_REVIEW, APPROVED, REJECTED, EXPORTED)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200))
    series: Mapped[str] = mapped_column(String(100), default="")
    price: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selling_points: Mapped[list] = mapped_column(JSONType, default=list)
    facts: Mapped[list] = mapped_column(JSONType, default=list)
    target_scenarios: Mapped[list] = mapped_column(JSONType, default=list)
    forbidden_claims: Mapped[list] = mapped_column(JSONType, default=list)
    assets: Mapped[list] = mapped_column(JSONType, default=list)  # S3 keys or file names
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    scripts: Mapped[list["Script"]] = relationship(back_populates="product")


class BrandGuide(Base):
    """Single-row table (id=1)."""

    __tablename__ = "brand_guide"

    id: Mapped[int] = mapped_column(primary_key=True)
    brand_name: Mapped[str] = mapped_column(String(100), default="")
    slogan: Mapped[str] = mapped_column(String(200), default="")
    tone: Mapped[str] = mapped_column(Text, default="")
    visual_style: Mapped[str] = mapped_column(Text, default="")
    banned_words: Mapped[list] = mapped_column(JSONType, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class VideoTemplate(Base):
    __tablename__ = "video_templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    total_seconds: Mapped[int] = mapped_column(Integer)
    aspect_ratio: Mapped[str] = mapped_column(String(20), default="9:16")
    # [{"name": "hook", "seconds": 3, "guidance": "..."}]
    beats: Mapped[list] = mapped_column(JSONType, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ModelProfile(Base):
    """A model configuration the team can pick in the UI.
    API keys are NOT stored here: `api_key_env` names an environment variable on the server."""

    __tablename__ = "model_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(200), default="")
    base_url: Mapped[str] = mapped_column(String(300), default="")
    api_key_env: Mapped[str] = mapped_column(String(100), default="")
    temperature: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_tokens: Mapped[int] = mapped_column(Integer, default=4000)
    # USD per 1M tokens, optional — only used to estimate cost in the stats page
    price_input_per_mtok: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_output_per_mtok: Mapped[float | None] = mapped_column(Float, nullable=True)
    enabled: Mapped[bool] = mapped_column(default=True)
    is_default: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class Script(Base):
    __tablename__ = "scripts"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    template_id: Mapped[int] = mapped_column(ForeignKey("video_templates.id"), index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("scripts.id"), nullable=True)

    title: Mapped[str] = mapped_column(String(200), default="")
    hook_variant: Mapped[str] = mapped_column(String(50), default="")
    total_seconds: Mapped[int] = mapped_column(Integer, default=0)
    shots: Mapped[list] = mapped_column(JSONType, default=list)
    issues: Mapped[list] = mapped_column(JSONType, default=list)
    status: Mapped[str] = mapped_column(String(20), default=ScriptStatus.IN_REVIEW, index=True)

    instruction: Mapped[str] = mapped_column(Text, default="")  # extra instruction used to generate
    model_profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("model_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    model_id: Mapped[str] = mapped_column(String(200), default="")
    # Generation metrics, for comparing models
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    input_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    output_tokens: Mapped[int | None] = mapped_column(Integer, nullable=True)
    initial_error_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    initial_warning_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    prompt_version: Mapped[str] = mapped_column(String(20), default="")
    edited: Mapped[bool] = mapped_column(default=False)

    # Optimistic locking: SQLAlchemy adds "WHERE version = <old>" to every UPDATE
    # and bumps it, so two people can't silently overwrite each other.
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    last_editor: Mapped[str] = mapped_column(String(100), default="", server_default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    __mapper_args__ = {"version_id_col": version}

    product: Mapped[Product] = relationship(back_populates="scripts")
    template: Mapped[VideoTemplate] = relationship()
    model_profile: Mapped[ModelProfile | None] = relationship()

    @property
    def model_profile_name(self) -> str:
        return self.model_profile.name if self.model_profile else ""
    reviews: Mapped[list["Review"]] = relationship(
        back_populates="script", order_by="Review.created_at", cascade="all, delete-orphan"
    )


class Review(Base):
    __tablename__ = "reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    script_id: Mapped[int] = mapped_column(ForeignKey("scripts.id", ondelete="CASCADE"), index=True)
    action: Mapped[str] = mapped_column(String(20))  # approve | reject | comment | export
    reason_tags: Mapped[list] = mapped_column(JSONType, default=list)
    note: Mapped[str] = mapped_column(Text, default="")
    reviewer: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    script: Mapped[Script] = relationship(back_populates="reviews")
