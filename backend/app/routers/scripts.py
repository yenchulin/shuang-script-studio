import csv
import io
import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from sqlalchemy.orm.exc import StaleDataError

from ..db import get_db
from ..generation import brand_ctx, generate_scripts, get_brand, regenerate_script, revalidate
from ..llm import LLMError
from ..models import ModelProfile, Product, Review, Script, ScriptStatus, VideoTemplate
from ..profiles import default_profile
from ..schemas import (
    GenerateIn,
    GenerateOut,
    RegenerateIn,
    ReviewIn,
    ScriptOut,
    ScriptSummary,
    ScriptUpdateIn,
)

router = APIRouter(prefix="/api", tags=["scripts"])


def _counts(s: Script) -> tuple[int, int]:
    e = sum(1 for i in s.issues or [] if i.get("level") == "error")
    w = sum(1 for i in s.issues or [] if i.get("level") == "warning")
    return e, w


def _summary(s: Script) -> ScriptSummary:
    o = ScriptSummary.model_validate(s)
    o.error_count, o.warning_count = _counts(s)
    return o


def _full(s: Script) -> ScriptOut:
    o = ScriptOut.model_validate(s)
    o.error_count, o.warning_count = _counts(s)
    o.product_name = s.product.name
    o.template_name = s.template.name
    o.template_seconds = s.template.total_seconds
    return o


def _load(db: Session, script_id: int) -> Script:
    s = db.execute(
        select(Script)
        .options(
            selectinload(Script.reviews),
            selectinload(Script.product),
            selectinload(Script.template),
            selectinload(Script.model_profile),
        )
        .where(Script.id == script_id)
    ).scalar_one_or_none()
    if not s:
        raise HTTPException(404, "找不到腳本")
    return s


# ---------- optimistic locking ----------
def _conflict(db: Session, script_id: int) -> HTTPException:
    db.rollback()
    current = _full(_load(db, script_id))
    who = current.last_editor or "其他人"
    return HTTPException(
        409,
        {
            "code": "version_conflict",
            "message": f"{who} 已經修改過這支腳本（目前是第 {current.version} 版）",
            "current": current.model_dump(mode="json"),
        },
    )


def _check_version(db: Session, s: Script, client_version: int | None) -> None:
    if client_version is not None and client_version != s.version:
        raise _conflict(db, s.id)


def _commit(db: Session, script_id: int) -> None:
    """Commit; if another request updated the row in between, report a conflict."""
    try:
        db.commit()
    except StaleDataError:
        raise _conflict(db, script_id) from None


# ---------- generate ----------
def _profiles(db: Session, ids: list[int] | None) -> list[ModelProfile]:
    if not ids:
        try:
            return [default_profile(db)]
        except LLMError as e:
            raise HTTPException(409, str(e)) from e
    rows = db.execute(select(ModelProfile).where(ModelProfile.id.in_(ids))).scalars().all()
    found = {p.id: p for p in rows}
    missing = [i for i in ids if i not in found]
    if missing:
        raise HTTPException(404, f"找不到模型設定：{missing}")
    disabled = [p.name for p in rows if not p.enabled]
    if disabled:
        raise HTTPException(409, f"模型已停用：{'、'.join(disabled)}")
    return [found[i] for i in dict.fromkeys(ids)]


@router.post("/products/{product_id}/scripts/generate", response_model=GenerateOut)
async def generate(product_id: int, body: GenerateIn, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(404, "找不到產品")
    template = db.get(VideoTemplate, body.template_id)
    if not template:
        raise HTTPException(404, "找不到模板")
    profiles = _profiles(db, body.model_profile_ids)
    outcome = await generate_scripts(
        db, product, template, profiles, body.count, body.hook_variants, body.instruction
    )
    if not outcome.scripts:
        # everything failed: report as an error so the UI shows it clearly
        raise HTTPException(502, "；".join(f"{e['profile']}：{e['message']}" for e in outcome.errors))
    return GenerateOut(scripts=[_summary(s) for s in outcome.scripts], errors=outcome.errors)


@router.get("/products/{product_id}/scripts", response_model=list[ScriptSummary])
def list_product_scripts(product_id: int, status: str | None = None, db: Session = Depends(get_db)):
    q = select(Script).options(selectinload(Script.model_profile)).where(Script.product_id == product_id)
    if status:
        q = q.where(Script.status == status)
    rows = db.execute(q.order_by(Script.created_at.desc(), Script.id.desc())).scalars().all()
    return [_summary(s) for s in rows]


@router.get("/scripts", response_model=list[ScriptSummary])
def list_scripts(status: str | None = None, db: Session = Depends(get_db)):
    q = select(Script).options(selectinload(Script.model_profile))
    if status:
        q = q.where(Script.status == status)
    rows = db.execute(q.order_by(Script.updated_at.desc()).limit(200)).scalars().all()
    return [_summary(s) for s in rows]


# ---------- single script ----------
@router.get("/scripts/{script_id}", response_model=ScriptOut)
def get_script(script_id: int, db: Session = Depends(get_db)):
    return _full(_load(db, script_id))


@router.patch("/scripts/{script_id}", response_model=ScriptOut)
def update_script(script_id: int, body: ScriptUpdateIn, db: Session = Depends(get_db)):
    s = _load(db, script_id)
    _check_version(db, s, body.version)
    if s.status in (ScriptStatus.APPROVED, ScriptStatus.EXPORTED):
        raise HTTPException(409, "已核准的腳本不能直接修改，請先重新生成或複製一版")
    if body.title is not None:
        s.title = body.title
    if body.shots is not None:
        shots = sorted(body.shots, key=lambda x: x.idx)
        for i, shot in enumerate(shots, start=1):
            shot.idx = i
        s.shots = [x.model_dump() for x in shots]
    s.edited = True
    s.last_editor = body.editor
    if s.status == ScriptStatus.REJECTED:
        s.status = ScriptStatus.IN_REVIEW  # edited after rejection → back to review
    revalidate(db, s)
    _commit(db, script_id)
    return _full(_load(db, script_id))


@router.post("/scripts/{script_id}/regenerate", response_model=ScriptOut)
async def regenerate(script_id: int, body: RegenerateIn, db: Session = Depends(get_db)):
    base = _load(db, script_id)
    profile = _profiles(db, [body.model_profile_id])[0] if body.model_profile_id else None
    try:
        new = await regenerate_script(db, base, body.instruction, body.shot_idx, profile)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    except LLMError as e:
        raise HTTPException(502, str(e)) from e
    return _full(_load(db, new.id))


@router.post("/scripts/{script_id}/duplicate", response_model=ScriptOut)
def duplicate(script_id: int, db: Session = Depends(get_db)):
    base = _load(db, script_id)
    copy = Script(
        product_id=base.product_id,
        template_id=base.template_id,
        parent_id=base.id,
        title=base.title,
        hook_variant=base.hook_variant,
        total_seconds=base.total_seconds,
        shots=list(base.shots),
        issues=list(base.issues),
        status=ScriptStatus.IN_REVIEW,
        instruction="(手動複製)",
        model_profile_id=base.model_profile_id,
        model_id=base.model_id,
        prompt_version=base.prompt_version,
        edited=True,
    )
    db.add(copy)
    db.commit()
    return _full(_load(db, copy.id))


@router.post("/scripts/{script_id}/reviews", response_model=ScriptOut)
def review(script_id: int, body: ReviewIn, db: Session = Depends(get_db)):
    s = _load(db, script_id)
    if body.action in ("approve", "reject"):
        if body.version is None:
            raise HTTPException(422, "核准／退回需要帶 version")
        _check_version(db, s, body.version)
        s.last_editor = body.reviewer
    if body.action == "approve":
        errors, _ = _counts(s)
        if errors:
            raise HTTPException(409, f"還有 {errors} 個錯誤，修正後才能核准")
        if s.status == ScriptStatus.EXPORTED:
            raise HTTPException(409, "已匯出")
        s.status = ScriptStatus.APPROVED
    elif body.action == "reject":
        if not body.reason_tags:
            raise HTTPException(422, "退回需要至少一個原因")
        s.status = ScriptStatus.REJECTED
    s.reviews.append(
        Review(action=body.action, reason_tags=body.reason_tags, note=body.note, reviewer=body.reviewer)
    )
    _commit(db, script_id)
    return _full(_load(db, script_id))


@router.post("/scripts/{script_id}/mark-exported", response_model=ScriptOut)
def mark_exported(script_id: int, reviewer: str = "", db: Session = Depends(get_db)):
    s = _load(db, script_id)
    if s.status not in (ScriptStatus.APPROVED, ScriptStatus.EXPORTED):
        raise HTTPException(409, "只有核准的腳本可以標記匯出")
    s.status = ScriptStatus.EXPORTED
    s.last_editor = reviewer
    s.reviews.append(Review(action="export", reviewer=reviewer))
    _commit(db, script_id)
    return _full(_load(db, script_id))


@router.get("/scripts/{script_id}/lineage", response_model=list[ScriptSummary])
def lineage(script_id: int, db: Session = Depends(get_db)):
    """Ancestors and direct children of a script."""
    s = _load(db, script_id)
    chain: list[Script] = []
    cur = s
    while cur.parent_id:
        cur = db.get(Script, cur.parent_id)
        if not cur:
            break
        chain.insert(0, cur)
    children = db.execute(select(Script).where(Script.parent_id == s.id)).scalars().all()
    return [_summary(x) for x in [*chain, s, *children]]


# ---------- exports ----------
SOURCE_LABEL = {"ai_generate": "AI 生成", "real_footage": "實拍", "template": "套版"}


@router.get("/scripts/{script_id}/export.csv")
def export_csv(script_id: int, db: Session = Depends(get_db)):
    s = _load(db, script_id)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([f"{s.product.name}｜{s.title}", f"模板：{s.template.name}", f"總長 {s.total_seconds} 秒"])
    w.writerow(["#", "段落", "秒數", "來源", "畫面", "鏡頭運動", "字卡", "配音", "素材"])
    for sh in s.shots:
        w.writerow([
            sh["idx"], sh.get("beat", ""), sh["seconds"], SOURCE_LABEL.get(sh["source"], sh["source"]),
            sh["visual"], sh.get("camera", ""), sh.get("on_screen_text", ""), sh.get("voiceover", ""),
            " | ".join(sh.get("asset_refs") or []),
        ])
    data = "\ufeff" + buf.getvalue()  # BOM so Excel opens Chinese correctly
    return Response(
        data.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="script-{s.id}.csv"'},
    )


@router.get("/scripts/{script_id}/export-prompts.json")
def export_prompts(script_id: int, db: Session = Depends(get_db)):
    """Prompts for the AI-generated shots, ready for the next stage (video model API)."""
    s = _load(db, script_id)
    brand = brand_ctx(get_brand(db))
    style = brand.get("visual_style", "")
    items = []
    for sh in s.shots:
        if sh["source"] != "ai_generate":
            continue
        prompt = "，".join(x for x in [sh["visual"], f"鏡頭：{sh.get('camera')}" if sh.get("camera") else "", style] if x)
        items.append({
            "shot_idx": sh["idx"],
            "duration_seconds": sh["seconds"],
            "aspect_ratio": s.template.aspect_ratio,
            "prompt": prompt,
            "reference_assets": sh.get("asset_refs") or [],
            "on_screen_text_overlay": sh.get("on_screen_text", ""),
        })
    payload = {"script_id": s.id, "product_sku": s.product.sku, "shots": items}
    return Response(
        json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="prompts-{s.id}.json"'},
    )
