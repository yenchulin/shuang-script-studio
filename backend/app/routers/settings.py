from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import storage
from ..config import get_settings
from ..llm import LLMError
from ..profiles import default_profile
from ..db import get_db
from ..models import BrandGuide, Script, VideoTemplate
from ..schemas import HOOK_VARIANTS, REJECT_TAGS, BrandGuideIn, BrandGuideOut, TemplateIn, TemplateOut

router = APIRouter(prefix="/api", tags=["settings"])


@router.get("/config")
def app_config(db: Session = Depends(get_db)):
    s = get_settings()
    try:
        dp = default_profile(db)
        default_model = {"id": dp.id, "name": dp.name, "provider": dp.provider}
    except LLMError:
        default_model = None
    return {
        "default_model": default_model,
        "vo_chars_per_second": s.vo_chars_per_second,
        "on_screen_text_max_chars": s.on_screen_text_max_chars,
        "reject_tags": REJECT_TAGS,
        "hook_variants": HOOK_VARIANTS,
        "s3_enabled": storage.enabled(),
    }


@router.get("/brand", response_model=BrandGuideOut)
def get_brand(db: Session = Depends(get_db)):
    b = db.get(BrandGuide, 1)
    if not b:
        b = BrandGuide(id=1)
        db.add(b)
        db.commit()
    return b


@router.put("/brand", response_model=BrandGuideOut)
def update_brand(body: BrandGuideIn, db: Session = Depends(get_db)):
    b = db.get(BrandGuide, 1) or BrandGuide(id=1)
    for k, v in body.model_dump().items():
        setattr(b, k, v)
    db.add(b)
    db.commit()
    return b


@router.get("/templates", response_model=list[TemplateOut])
def list_templates(db: Session = Depends(get_db)):
    return db.execute(select(VideoTemplate).order_by(VideoTemplate.id)).scalars().all()


@router.post("/templates", response_model=TemplateOut, status_code=201)
def create_template(body: TemplateIn, db: Session = Depends(get_db)):
    t = VideoTemplate(**body.model_dump())
    db.add(t)
    db.commit()
    return t


@router.put("/templates/{template_id}", response_model=TemplateOut)
def update_template(template_id: int, body: TemplateIn, db: Session = Depends(get_db)):
    t = db.get(VideoTemplate, template_id)
    if not t:
        raise HTTPException(404, "找不到模板")
    for k, v in body.model_dump().items():
        setattr(t, k, v)
    db.commit()
    return t


@router.delete("/templates/{template_id}", status_code=204)
def delete_template(template_id: int, db: Session = Depends(get_db)):
    t = db.get(VideoTemplate, template_id)
    if not t:
        raise HTTPException(404, "找不到模板")
    if db.execute(select(Script.id).where(Script.template_id == template_id).limit(1)).first():
        raise HTTPException(409, "已有腳本使用這個模板，無法刪除")
    db.delete(t)
    db.commit()
