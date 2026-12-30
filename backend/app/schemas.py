from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ShotSource = Literal["ai_generate", "real_footage", "template"]

REJECT_TAGS = ["太硬銷", "語氣不對", "宣稱不實", "畫面不可行", "開場不吸引人", "太長", "其他"]
HOOK_VARIANTS = ["痛點型", "情境型", "提問型", "反差型", "事實型"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Product ----------
class ProductBase(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    series: str = ""
    price: int | None = None
    selling_points: list[str] = []
    facts: list[str] = []
    target_scenarios: list[str] = []
    forbidden_claims: list[str] = []
    assets: list[str] = []


class ProductIn(ProductBase):
    pass


class ProductOut(ProductBase, ORM):
    id: int
    created_at: datetime
    updated_at: datetime
    status_counts: dict[str, int] = {}


# ---------- Brand ----------
class BrandGuideIn(BaseModel):
    brand_name: str = ""
    slogan: str = ""
    tone: str = ""
    visual_style: str = ""
    banned_words: list[str] = []
    notes: str = ""


class BrandGuideOut(BrandGuideIn, ORM):
    id: int


# ---------- Template ----------
class Beat(BaseModel):
    name: str
    seconds: int | None = None
    guidance: str = ""


class TemplateIn(BaseModel):
    name: str
    total_seconds: int = Field(gt=0, le=180)
    aspect_ratio: str = "9:16"
    beats: list[Beat] = []
    notes: str = ""


class TemplateOut(TemplateIn, ORM):
    id: int


# ---------- Script ----------
class Shot(BaseModel):
    idx: int
    seconds: float = Field(gt=0, le=60)
    source: ShotSource
    beat: str = ""
    visual: str
    camera: str = ""
    on_screen_text: str = ""
    voiceover: str = ""
    asset_refs: list[str] = []


class ScriptDraft(BaseModel):
    """What the LLM must return."""

    title: str
    hook_variant: str
    shots: list[Shot] = Field(min_length=1)


class Issue(BaseModel):
    level: Literal["error", "warning"]
    code: str
    message: str
    shot_idx: int | None = None


class ReviewOut(ORM):
    id: int
    action: str
    reason_tags: list[str]
    note: str
    reviewer: str
    created_at: datetime


# ---------- Model profiles ----------
class ModelProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    provider: str
    model: str = ""
    base_url: str = ""
    api_key_env: str = ""
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int = Field(default=4000, ge=256, le=64000)
    price_input_per_mtok: float | None = Field(default=None, ge=0)
    price_output_per_mtok: float | None = Field(default=None, ge=0)
    enabled: bool = True
    notes: str = ""


class ModelProfileOut(ModelProfileIn, ORM):
    id: int
    is_default: bool
    key_configured: bool = False  # whether api_key_env is set on the server (key itself never sent)
    script_count: int = 0


class ProviderInfoOut(BaseModel):
    id: str
    label: str
    needs_api_key: bool
    base_url_hint: str
    model_hint: str


class ModelTestOut(BaseModel):
    ok: bool
    message: str
    latency_ms: int | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    sample: dict | None = None


class ModelStatsOut(BaseModel):
    profile_id: int
    name: str
    provider: str
    model: str
    enabled: bool
    total: int
    in_review: int
    approved: int  # approved + exported
    rejected: int
    approval_rate: float | None  # approved / (approved + rejected)
    clean_rate: float | None  # share generated with zero errors
    avg_initial_errors: float | None
    edited_rate: float | None  # share of decided scripts a human edited before deciding
    avg_latency_ms: float | None
    avg_input_tokens: float | None
    avg_output_tokens: float | None
    est_cost_per_script_usd: float | None
    top_reject_tags: list[tuple[str, int]]


class ScriptSummary(ORM):
    id: int
    product_id: int
    template_id: int
    parent_id: int | None
    title: str
    hook_variant: str
    total_seconds: int
    status: str
    edited: bool
    version: int
    last_editor: str = ""
    model_profile_id: int | None = None
    model_profile_name: str = ""
    model_id: str = ""
    latency_ms: int | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    error_count: int = 0
    warning_count: int = 0
    created_at: datetime
    updated_at: datetime


class ScriptOut(ScriptSummary):
    shots: list[Shot]
    issues: list[Issue]
    instruction: str
    prompt_version: str
    reviews: list[ReviewOut] = []
    product_name: str = ""
    template_name: str = ""
    template_seconds: int = 0


class GenerateIn(BaseModel):
    template_id: int
    count: int = Field(default=3, ge=1, le=5)  # versions per model
    hook_variants: list[str] | None = None
    instruction: str = ""
    model_profile_ids: list[int] | None = Field(default=None, max_length=4)  # None = default model


class GenerateError(BaseModel):
    profile: str
    message: str
    failed: int


class GenerateOut(BaseModel):
    scripts: list["ScriptSummary"]
    errors: list[GenerateError]


class ScriptUpdateIn(BaseModel):
    version: int  # the version the client loaded; mismatch → 409
    title: str | None = None
    shots: list[Shot] | None = None
    editor: str = ""


class RegenerateIn(BaseModel):
    instruction: str = ""
    shot_idx: int | None = None  # only rewrite this shot
    model_profile_id: int | None = None  # None = same model as the base script


class ReviewIn(BaseModel):
    action: Literal["approve", "reject", "comment"]
    reason_tags: list[str] = []
    note: str = ""
    reviewer: str = ""
    # Required for approve/reject so nobody approves content they haven't seen.
    version: int | None = None


class ImportResult(BaseModel):
    created: int
    updated: int
    errors: list[str]

GenerateOut.model_rebuild()
