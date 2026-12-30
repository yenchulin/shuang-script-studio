"""Builds prompts from DB state, calls the LLM, validates, and stores scripts."""

import asyncio
import time
from collections import Counter
from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .llm import LLMError, LLMResult, ModelSpec, get_provider
from .llm.prompts import (
    PROMPT_VERSION,
    build_generate_prompt,
    build_regenerate_prompt,
    build_system_prompt,
)
from .models import BrandGuide, ModelProfile, Product, Review, Script, ScriptStatus, VideoTemplate
from .profiles import default_profile, spec_for
from .schemas import HOOK_VARIANTS, ScriptDraft, Shot
from .validation import validate_script


# ---------- context builders ----------
def product_ctx(p: Product) -> dict[str, Any]:
    return {
        "sku": p.sku,
        "name": p.name,
        "series": p.series,
        "price": p.price,
        "selling_points": p.selling_points or [],
        "facts": p.facts or [],
        "target_scenarios": p.target_scenarios or [],
        "forbidden_claims": p.forbidden_claims or [],
        "assets": p.assets or [],
    }


def template_ctx(t: VideoTemplate) -> dict[str, Any]:
    return {
        "name": t.name,
        "total_seconds": t.total_seconds,
        "aspect_ratio": t.aspect_ratio,
        "beats": t.beats or [],
        "notes": t.notes,
    }


def brand_ctx(b: BrandGuide | None) -> dict[str, Any]:
    if not b:
        return {}
    return {
        "brand_name": b.brand_name,
        "slogan": b.slogan,
        "tone": b.tone,
        "visual_style": b.visual_style,
        "banned_words": b.banned_words or [],
        "notes": b.notes,
    }


def script_ctx(s: Script) -> dict[str, Any]:
    return {"title": s.title, "hook_variant": s.hook_variant, "shots": s.shots}


def get_brand(db: Session) -> BrandGuide | None:
    return db.get(BrandGuide, 1)


def feedback_ctx(db: Session, template_id: int) -> dict[str, Any]:
    """Rejection reasons to steer the model away from repeated mistakes."""
    n = get_settings().feedback_recent_rejections
    rows = db.execute(
        select(Review)
        .join(Script)
        .where(Review.action == "reject", Script.template_id == template_id)
        .order_by(Review.created_at.desc())
        .limit(50)
    ).scalars().all()
    counts = Counter(tag for r in rows for tag in (r.reason_tags or []))
    notes = [r.note for r in rows if r.note][:n]
    return {"tag_counts": dict(counts), "recent_notes": notes}


def fewshot_examples(db: Session, template_id: int, exclude_product_id: int | None = None) -> list[dict]:
    k = get_settings().fewshot_approved_count
    q = (
        select(Script)
        .where(
            Script.template_id == template_id,
            Script.status.in_([ScriptStatus.APPROVED, ScriptStatus.EXPORTED]),
        )
        .order_by(Script.updated_at.desc())
        .limit(k * 3)
    )
    rows = db.execute(q).scalars().all()
    # prefer other products so the model doesn't copy the same product's copy
    rows.sort(key=lambda s: s.product_id == exclude_product_id)
    return [script_ctx(s) for s in rows[:k]]


# ---------- LLM call ----------
@dataclass
class Generated:
    draft: ScriptDraft
    result: LLMResult
    latency_ms: int
    model_id: str


def _call_llm(spec: ModelSpec, system: str, user: str, context: dict[str, Any]) -> Generated:
    provider = get_provider(spec)
    last_err: Exception | None = None
    started = time.perf_counter()
    for _ in range(2):  # one retry on malformed output
        result = provider.generate_script(system, user, context)
        try:
            draft = ScriptDraft.model_validate(result.data)
            # normalise indices 1..n in order
            draft.shots.sort(key=lambda s: s.idx)
            for i, shot in enumerate(draft.shots, start=1):
                shot.idx = i
            latency = int((time.perf_counter() - started) * 1000)
            return Generated(draft, result, latency, provider.model_id)
        except ValidationError as e:
            last_err = e
    raise LLMError(f"模型回傳格式不正確：{last_err}")


def _finalize(
    db: Session,
    product: Product,
    template: VideoTemplate,
    profile: ModelProfile,
    gen: Generated,
    *,
    instruction: str,
    parent_id: int | None = None,
) -> Script:
    draft = gen.draft
    issues = validate_script(draft.title, draft.shots, product, template, get_brand(db))
    errors = sum(1 for i in issues if i.level == "error")
    script = Script(
        product_id=product.id,
        template_id=template.id,
        parent_id=parent_id,
        title=draft.title,
        hook_variant=draft.hook_variant,
        total_seconds=round(sum(s.seconds for s in draft.shots)),
        shots=[s.model_dump() for s in draft.shots],
        issues=[i.model_dump() for i in issues],
        status=ScriptStatus.IN_REVIEW,
        instruction=instruction,
        model_profile_id=profile.id,
        model_id=gen.model_id,
        prompt_version=PROMPT_VERSION,
        latency_ms=gen.latency_ms,
        input_tokens=gen.result.input_tokens,
        output_tokens=gen.result.output_tokens,
        initial_error_count=errors,
        initial_warning_count=len(issues) - errors,
    )
    db.add(script)
    return script


@dataclass
class GenerationOutcome:
    scripts: list[Script]
    errors: list[dict[str, Any]]  # [{"profile": name, "message": str}]


async def generate_scripts(
    db: Session,
    product: Product,
    template: VideoTemplate,
    profiles: list[ModelProfile],
    count: int,
    hook_variants: list[str] | None,
    instruction: str,
) -> GenerationOutcome:
    """Generate `count` versions per profile. Every profile gets the same hook variants,
    so outputs are comparable side by side. One failing model doesn't block the others."""
    hooks = hook_variants or HOOK_VARIANTS
    hooks = [hooks[i % len(hooks)] for i in range(count)]

    system = build_system_prompt(
        brand_ctx(get_brand(db)),
        get_settings().vo_chars_per_second,
        feedback_ctx(db, template.id),
        fewshot_examples(db, template.id, product.id),
    )
    p_ctx, t_ctx = product_ctx(product), template_ctx(template)
    specs = {p.id: spec_for(p) for p in profiles}

    async def one(profile: ModelProfile, hook: str) -> Generated:
        user = build_generate_prompt(p_ctx, t_ctx, hook, instruction)
        ctx = {"product": p_ctx, "template": t_ctx, "hook_variant": hook}
        return await asyncio.to_thread(_call_llm, specs[profile.id], system, user, ctx)

    jobs = [(p, h) for p in profiles for h in hooks]
    results = await asyncio.gather(*(one(p, h) for p, h in jobs), return_exceptions=True)

    scripts: list[Script] = []
    errors: dict[int, dict[str, Any]] = {}
    for (profile, _), res in zip(jobs, results):
        if isinstance(res, BaseException):
            msg = str(res) if isinstance(res, LLMError) else f"{type(res).__name__}: {res}"
            errors.setdefault(profile.id, {"profile": profile.name, "message": msg, "failed": 0})
            errors[profile.id]["failed"] += 1
            continue
        scripts.append(_finalize(db, product, template, profile, res, instruction=instruction))
    db.commit()
    return GenerationOutcome(scripts, list(errors.values()))


async def regenerate_script(
    db: Session,
    base: Script,
    instruction: str,
    shot_idx: int | None,
    profile: ModelProfile | None = None,
) -> Script:
    product, template = base.product, base.template
    if shot_idx is not None and shot_idx not in {s["idx"] for s in base.shots}:
        raise ValueError(f"找不到鏡頭 {shot_idx}")
    if profile is None:
        bp = base.model_profile
        profile = bp if bp is not None and bp.enabled else default_profile(db)

    system = build_system_prompt(
        brand_ctx(get_brand(db)),
        get_settings().vo_chars_per_second,
        feedback_ctx(db, template.id),
        fewshot_examples(db, template.id, product.id),
    )
    p_ctx, t_ctx, b_ctx = product_ctx(product), template_ctx(template), script_ctx(base)
    user = build_regenerate_prompt(p_ctx, t_ctx, b_ctx, instruction, shot_idx)
    ctx = {"product": p_ctx, "template": t_ctx, "base_script": b_ctx, "shot_idx": shot_idx}
    gen = await asyncio.to_thread(_call_llm, spec_for(profile), system, user, ctx)

    if shot_idx is not None:
        # Trust only the requested shot from the model; keep everything else exactly as before.
        new_shot = next((s for s in gen.draft.shots if s.idx == shot_idx), None)
        if new_shot is None:
            raise LLMError("模型沒有回傳指定鏡頭")
        shots = [Shot.model_validate(s) for s in base.shots]
        shots = [new_shot if s.idx == shot_idx else s for s in shots]
        gen.draft = ScriptDraft(title=base.title, hook_variant=base.hook_variant, shots=shots)

    script = _finalize(db, product, template, profile, gen, instruction=instruction, parent_id=base.id)
    db.commit()
    return script


def revalidate(db: Session, script: Script) -> None:
    shots = [Shot.model_validate(s) for s in script.shots]
    issues = validate_script(script.title, shots, script.product, script.template, get_brand(db))
    script.issues = [i.model_dump() for i in issues]
    script.total_seconds = round(sum(s.seconds for s in shots))
