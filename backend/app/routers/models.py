"""Model management: the team adds/edits/tests models here and compares how they perform."""

import asyncio
from collections import Counter, defaultdict
from statistics import mean

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..generation import _call_llm
from ..llm import PROVIDERS, LLMError
from ..llm.prompts import build_generate_prompt
from ..models import ModelProfile, Script, ScriptStatus
from ..profiles import read_key, set_default, spec_for, valid_key_env
from ..schemas import ModelProfileIn, ModelProfileOut, ModelStatsOut, ModelTestOut, ProviderInfoOut

router = APIRouter(prefix="/api", tags=["models"])


def _counts(db: Session) -> dict[int, int]:
    rows = db.execute(
        select(Script.model_profile_id, func.count()).group_by(Script.model_profile_id)
    ).all()
    return {pid: n for pid, n in rows if pid is not None}


def _out(p: ModelProfile, counts: dict[int, int]) -> ModelProfileOut:
    o = ModelProfileOut.model_validate(p)
    info = PROVIDERS.get(p.provider)
    o.key_configured = (not info or not info.needs_api_key) or bool(read_key(p.api_key_env))
    o.script_count = counts.get(p.id, 0)
    return o


def _validate(body: ModelProfileIn) -> None:
    info = PROVIDERS.get(body.provider)
    if not info:
        raise HTTPException(422, f"不支援的 provider：{body.provider}")
    if body.provider != "mock" and not body.model.strip():
        raise HTTPException(422, "請填模型名稱")
    if not valid_key_env(body.api_key_env):
        raise HTTPException(422, "API key 環境變數名稱必須是大寫、以 _API_KEY 結尾，例如 OPENAI_API_KEY")
    if info.needs_api_key and not body.api_key_env:
        raise HTTPException(422, "這個 provider 需要 API key 環境變數名稱")
    if body.base_url and body.provider in ("openai", "anthropic") and not body.base_url.startswith("https://"):
        if not body.base_url.startswith(("http://localhost", "http://127.0.0.1", "http://host.docker.internal")):
            raise HTTPException(422, "Base URL 必須是 https://（本機 Ollama 等除外）")


def _get(db: Session, profile_id: int) -> ModelProfile:
    p = db.get(ModelProfile, profile_id)
    if not p:
        raise HTTPException(404, "找不到模型設定")
    return p


@router.get("/llm-providers", response_model=list[ProviderInfoOut])
def list_providers():
    return [
        ProviderInfoOut(
            id=k, label=v.label, needs_api_key=v.needs_api_key, base_url_hint=v.base_url_hint, model_hint=v.model_hint
        )
        for k, v in PROVIDERS.items()
    ]


@router.get("/model-profiles", response_model=list[ModelProfileOut])
def list_profiles(db: Session = Depends(get_db)):
    counts = _counts(db)
    rows = db.execute(select(ModelProfile).order_by(ModelProfile.id)).scalars().all()
    return [_out(p, counts) for p in rows]


@router.post("/model-profiles", response_model=ModelProfileOut, status_code=201)
def create_profile(body: ModelProfileIn, db: Session = Depends(get_db)):
    _validate(body)
    if db.execute(select(ModelProfile).where(ModelProfile.name == body.name)).scalar_one_or_none():
        raise HTTPException(409, "名稱已存在")
    p = ModelProfile(**body.model_dump())
    if not db.execute(select(ModelProfile.id).where(ModelProfile.enabled.is_(True)).limit(1)).first():
        p.is_default = True
    db.add(p)
    db.commit()
    return _out(p, {})


@router.put("/model-profiles/{profile_id}", response_model=ModelProfileOut)
def update_profile(profile_id: int, body: ModelProfileIn, db: Session = Depends(get_db)):
    _validate(body)
    p = _get(db, profile_id)
    clash = db.execute(
        select(ModelProfile).where(ModelProfile.name == body.name, ModelProfile.id != profile_id)
    ).scalar_one_or_none()
    if clash:
        raise HTTPException(409, "名稱已存在")
    if p.is_default and not body.enabled:
        raise HTTPException(409, "預設模型不能停用，請先把別的模型設為預設")
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    db.commit()
    return _out(p, _counts(db))


@router.post("/model-profiles/{profile_id}/default", response_model=ModelProfileOut)
def make_default(profile_id: int, db: Session = Depends(get_db)):
    p = _get(db, profile_id)
    set_default(db, p)
    db.commit()
    return _out(p, _counts(db))


@router.delete("/model-profiles/{profile_id}", status_code=204)
def delete_profile(profile_id: int, db: Session = Depends(get_db)):
    p = _get(db, profile_id)
    n = _counts(db).get(p.id, 0)
    if n:
        raise HTTPException(409, f"已有 {n} 支腳本由這個模型產生，刪除會失去比較紀錄。請改用「停用」")
    if p.is_default:
        raise HTTPException(409, "預設模型不能刪除，請先把別的模型設為預設")
    db.delete(p)
    db.commit()


# ---------- test ----------
_SAMPLE_PRODUCT = {
    "sku": "test", "name": "測試商品", "series": "", "price": 990,
    "selling_points": ["輕薄", "透氣"], "facts": [], "target_scenarios": ["上班"],
    "forbidden_claims": [], "assets": [],
}
_SAMPLE_TEMPLATE = {
    "name": "6 秒測試", "total_seconds": 6, "aspect_ratio": "9:16",
    "beats": [{"name": "hook", "seconds": 3, "guidance": ""}, {"name": "CTA", "seconds": 3, "guidance": ""}],
    "notes": "",
}


@router.post("/model-profiles/{profile_id}/test", response_model=ModelTestOut)
async def test_profile(profile_id: int, db: Session = Depends(get_db)):
    """A small real call to check key, model name and structured output all work."""
    p = _get(db, profile_id)
    system = "你是短影音編劇。用台灣繁體中文。完成後呼叫 submit_script 工具提交結果。"
    user = build_generate_prompt(_SAMPLE_PRODUCT, _SAMPLE_TEMPLATE, "痛點型", "這是連線測試，寫最短的版本即可。")
    ctx = {"product": _SAMPLE_PRODUCT, "template": _SAMPLE_TEMPLATE, "hook_variant": "痛點型"}
    try:
        gen = await asyncio.wait_for(asyncio.to_thread(_call_llm, spec_for(p), system, user, ctx), timeout=150)
    except LLMError as e:
        return ModelTestOut(ok=False, message=str(e))
    except asyncio.TimeoutError:
        return ModelTestOut(ok=False, message="超過 150 秒沒有回應")
    except Exception as e:  # noqa: BLE001 — surface anything to the UI
        return ModelTestOut(ok=False, message=f"{type(e).__name__}: {e}")
    d = gen.draft
    return ModelTestOut(
        ok=True,
        message=f"成功：回傳 {len(d.shots)} 個鏡頭",
        latency_ms=gen.latency_ms,
        input_tokens=gen.result.input_tokens,
        output_tokens=gen.result.output_tokens,
        sample={"title": d.title, "first_shot": d.shots[0].model_dump()},
    )


# ---------- stats ----------
def _avg(xs: list[float]) -> float | None:
    xs = [x for x in xs if x is not None]
    return round(mean(xs), 2) if xs else None


def _rate(num: int, den: int) -> float | None:
    return round(num / den, 3) if den else None


@router.get("/model-profiles/stats", response_model=list[ModelStatsOut])
def model_stats(template_id: int | None = None, db: Session = Depends(get_db)):
    q = select(Script).options(selectinload(Script.reviews)).where(Script.model_profile_id.is_not(None))
    if template_id:
        q = q.where(Script.template_id == template_id)
    by_profile: dict[int, list[Script]] = defaultdict(list)
    for s in db.execute(q).scalars():
        by_profile[s.model_profile_id].append(s)

    out = []
    for p in db.execute(select(ModelProfile).order_by(ModelProfile.id)).scalars():
        rows = by_profile.get(p.id, [])
        approved = [s for s in rows if s.status in (ScriptStatus.APPROVED, ScriptStatus.EXPORTED)]
        rejected = [s for s in rows if s.status == ScriptStatus.REJECTED]
        decided = approved + rejected
        initial = [s.initial_error_count for s in rows if s.initial_error_count is not None]
        tags = Counter(t for s in rows for r in s.reviews if r.action == "reject" for t in (r.reason_tags or []))

        cost = None
        if p.price_input_per_mtok is not None or p.price_output_per_mtok is not None:
            per = [
                ((s.input_tokens or 0) * (p.price_input_per_mtok or 0) + (s.output_tokens or 0) * (p.price_output_per_mtok or 0)) / 1e6
                for s in rows
                if s.input_tokens is not None or s.output_tokens is not None
            ]
            cost = round(mean(per), 5) if per else None

        out.append(
            ModelStatsOut(
                profile_id=p.id,
                name=p.name,
                provider=p.provider,
                model=p.model,
                enabled=p.enabled,
                total=len(rows),
                in_review=sum(1 for s in rows if s.status == ScriptStatus.IN_REVIEW),
                approved=len(approved),
                rejected=len(rejected),
                approval_rate=_rate(len(approved), len(decided)),
                clean_rate=_rate(sum(1 for e in initial if e == 0), len(initial)),
                avg_initial_errors=_avg(initial),
                edited_rate=_rate(sum(1 for s in decided if s.edited), len(decided)),
                avg_latency_ms=_avg([s.latency_ms for s in rows]),
                avg_input_tokens=_avg([s.input_tokens for s in rows]),
                avg_output_tokens=_avg([s.output_tokens for s in rows]),
                est_cost_per_script_usd=cost,
                top_reject_tags=tags.most_common(3),
            )
        )
    return out
