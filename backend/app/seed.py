"""Seed the brand guide, one template and three sample products.

    python -m app.seed

Product facts below are placeholders — replace them with real data before using Bedrock,
because the model is told to rely only on these fields.
"""

from sqlalchemy import select

from .db import create_all, get_db
from .models import BrandGuide, Product, VideoTemplate

BRAND = dict(
    brand_name="Shuāng 雙",
    slogan="Where Comfort Meets Confidence",
    tone="溫和、不張揚、像朋友分享；中英夾雜可以，但不要網紅腔；重點放在舒適與自在，而不是性感或身材",
    visual_style="自然光、米白與大地色系、乾淨留白、柔焦、日常生活感",
    banned_words=["性感", "爆乳", "集中托高", "瘦身", "塑身", "神器", "最強", "第一"],
    notes="避免身材焦慮的說法；不比較身材；人物畫面以生活情境為主",
)

TEMPLATE = dict(
    name="15 秒社群短片",
    total_seconds=15,
    aspect_ratio="9:16",
    beats=[
        {"name": "hook", "seconds": 3, "guidance": "前 3 秒抓住注意力：痛點、提問或反差"},
        {"name": "痛點", "seconds": 3, "guidance": "點出日常不舒服的情境，同理而不誇張"},
        {"name": "展示", "seconds": 6, "guidance": "用 1–2 個鏡頭展示核心賣點，優先布料與產品特寫"},
        {"name": "CTA", "seconds": 3, "guidance": "品牌 Logo＋產品名＋價格，行動呼籲"},
    ],
    notes="手機直式觀看，字卡要大、要短",
)

PRODUCTS = [
    dict(
        sku="breath-2", name="呼吸杯2.0", series="呼吸系列", price=910,
        selling_points=["輕薄透氣", "無鋼圈", "薄得更隱形"],
        facts=["（請填入實際布料成分）", "（請填入尺寸範圍）"],
        target_scenarios=["上班", "夏天", "通勤"],
        forbidden_claims=["矯正", "豐胸", "醫療"],
        assets=["breath2_flatlay.jpg", "breath2_fabric_macro.jpg"],
    ),
    dict(
        sku="hug-2", name="抱抱杯2.0", series="抱抱系列", price=920,
        selling_points=["柔軟包覆", "支撐自然", "穿了像沒穿"],
        facts=["（請填入實際布料成分）", "（請填入尺寸範圍）"],
        target_scenarios=["居家", "週末", "長時間穿著"],
        forbidden_claims=["矯正", "豐胸", "醫療"],
        assets=["hug2_flatlay.jpg"],
    ),
    dict(
        sku="lift-1", name="輕輕提", series="輕輕提系列", price=None,
        selling_points=["輕盈", "貼合", "歸位"],
        facts=["（請填入實際布料成分與價格）"],
        target_scenarios=["上班", "運動後"],
        forbidden_claims=["矯正", "豐胸", "醫療", "集中"],
        assets=[],
    ),
]


def main() -> None:
    create_all()
    gen = get_db()
    db = next(gen)
    try:
        if not db.get(BrandGuide, 1):
            db.add(BrandGuide(id=1, **BRAND))
        if not db.execute(select(VideoTemplate)).first():
            db.add(VideoTemplate(**TEMPLATE))
        for p in PRODUCTS:
            if not db.execute(select(Product).where(Product.sku == p["sku"])).scalar_one_or_none():
                db.add(Product(**p))
        db.commit()
    finally:
        gen.close()
    print("Seeded.")


if __name__ == "__main__":
    main()
