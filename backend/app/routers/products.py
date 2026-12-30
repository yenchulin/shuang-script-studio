import csv
import io

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import storage
from ..db import get_db
from ..models import Product, Script
from ..schemas import ImportResult, ProductIn, ProductOut

router = APIRouter(prefix="/api/products", tags=["products"])

LIST_FIELDS = ["selling_points", "facts", "target_scenarios", "forbidden_claims", "assets"]


def _status_counts(db: Session, product_ids: list[int]) -> dict[int, dict[str, int]]:
    rows = db.execute(
        select(Script.product_id, Script.status, func.count())
        .where(Script.product_id.in_(product_ids))
        .group_by(Script.product_id, Script.status)
    ).all()
    out: dict[int, dict[str, int]] = {}
    for pid, st, n in rows:
        out.setdefault(pid, {})[st] = n
    return out


def _out(p: Product, counts: dict[str, int] | None = None) -> ProductOut:
    o = ProductOut.model_validate(p)
    o.status_counts = counts or {}
    return o


@router.get("", response_model=list[ProductOut])
def list_products(db: Session = Depends(get_db)):
    products = db.execute(select(Product).order_by(Product.id)).scalars().all()
    counts = _status_counts(db, [p.id for p in products])
    return [_out(p, counts.get(p.id)) for p in products]


@router.post("", response_model=ProductOut, status_code=201)
def create_product(body: ProductIn, db: Session = Depends(get_db)):
    if db.execute(select(Product).where(Product.sku == body.sku)).scalar_one_or_none():
        raise HTTPException(409, f"SKU {body.sku} 已存在")
    p = Product(**body.model_dump())
    db.add(p)
    db.commit()
    return _out(p)


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "找不到產品")
    return _out(p, _status_counts(db, [p.id]).get(p.id))


@router.put("/{product_id}", response_model=ProductOut)
def update_product(product_id: int, body: ProductIn, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "找不到產品")
    clash = db.execute(
        select(Product).where(Product.sku == body.sku, Product.id != product_id)
    ).scalar_one_or_none()
    if clash:
        raise HTTPException(409, f"SKU {body.sku} 已存在")
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    db.commit()
    return _out(p, _status_counts(db, [p.id]).get(p.id))


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "找不到產品")
    db.delete(p)
    db.commit()


@router.post("/import", response_model=ImportResult)
async def import_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """CSV columns: sku,name,series,price,selling_points,facts,target_scenarios,forbidden_claims,assets
    List fields are separated by `|`. Upserts by SKU."""
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("big5", errors="replace")  # Excel on zh-TW Windows

    reader = csv.DictReader(io.StringIO(text))
    created = updated = 0
    errors: list[str] = []
    for line_no, row in enumerate(reader, start=2):
        row = {(k or "").strip(): (v or "").strip() for k, v in row.items()}
        data: dict = {
            "sku": row.get("sku", ""),
            "name": row.get("name", ""),
            "series": row.get("series", ""),
            "price": int(row["price"]) if row.get("price", "").isdigit() else None,
        }
        for f in LIST_FIELDS:
            data[f] = [x.strip() for x in row.get(f, "").split("|") if x.strip()]
        try:
            body = ProductIn(**data)
        except ValidationError as e:
            errors.append(f"第 {line_no} 行：{e.errors()[0]['msg']}")
            continue
        existing = db.execute(select(Product).where(Product.sku == body.sku)).scalar_one_or_none()
        if existing:
            for k, v in body.model_dump().items():
                setattr(existing, k, v)
            updated += 1
        else:
            db.add(Product(**body.model_dump()))
            created += 1
    db.commit()
    return ImportResult(created=created, updated=updated, errors=errors)


# ---------- assets (S3) ----------
class PresignIn(BaseModel):
    filename: str
    content_type: str = "application/octet-stream"


@router.post("/{product_id}/assets/presign")
def presign_asset_upload(product_id: int, body: PresignIn, db: Session = Depends(get_db)):
    if not storage.enabled():
        raise HTTPException(400, "未設定 S3_BUCKET，素材上傳停用")
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "找不到產品")
    return storage.presign_upload(p.sku, body.filename, body.content_type)


class AssetKeyIn(BaseModel):
    key: str


@router.post("/{product_id}/assets", response_model=ProductOut)
def attach_asset(product_id: int, body: AssetKeyIn, db: Session = Depends(get_db)):
    """Call after the browser finished PUT-ing to the presigned URL."""
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "找不到產品")
    if body.key not in (p.assets or []):
        p.assets = [*(p.assets or []), body.key]
    db.commit()
    return _out(p)


@router.get("/{product_id}/assets/url")
def asset_url(product_id: int, key: str, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or key not in (p.assets or []):
        raise HTTPException(404, "找不到素材")
    if not storage.enabled():
        return {"url": None}
    return {"url": storage.presign_get(key)}
