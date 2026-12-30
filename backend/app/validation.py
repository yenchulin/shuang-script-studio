"""Automatic checks that run before a human sees a script."""

import re

from .config import get_settings
from .models import BrandGuide, Product, VideoTemplate
from .schemas import Issue, Shot

# Visual descriptions that suggest a person wearing the product on body.
# AI video tools often refuse these and ad platforms often reject them,
# so they should be shot for real.
ON_BODY_KEYWORDS = [
    "穿著內衣", "穿內衣", "上身", "試穿", "穿上", "模特兒穿", "胸部", "胸型",
    "罩杯特寫", "身穿", "穿著胸罩", "只穿", "內衣模特",
]

_SPOKEN_CHAR = re.compile(r"[\u3400-\u9fff\uf900-\ufaffA-Za-z0-9]")


def spoken_length(text: str) -> int:
    """Count characters that take time to speak (CJK, letters, digits)."""
    return len(_SPOKEN_CHAR.findall(text or ""))


def vo_char_limit(seconds: float) -> int:
    return int(seconds * get_settings().vo_chars_per_second)


def _find_terms(text: str, terms: list[str]) -> list[str]:
    return [t for t in terms if t and t in (text or "")]


def validate_script(
    title: str,
    shots: list[Shot],
    product: Product,
    template: VideoTemplate,
    brand: BrandGuide | None,
) -> list[Issue]:
    s = get_settings()
    issues: list[Issue] = []

    banned = list(product.forbidden_claims or []) + list((brand.banned_words if brand else []) or [])

    # Title
    for term in _find_terms(title, banned):
        issues.append(Issue(level="error", code="banned_term", message=f"標題含禁用詞「{term}」"))

    # Shots
    seen_idx = set()
    for shot in shots:
        i = shot.idx
        if i in seen_idx:
            issues.append(Issue(level="error", code="dup_idx", message="鏡頭編號重複", shot_idx=i))
        seen_idx.add(i)

        vo_len = spoken_length(shot.voiceover)
        limit = vo_char_limit(shot.seconds)
        if vo_len > limit:
            issues.append(
                Issue(
                    level="error",
                    code="vo_too_long",
                    message=f"配音 {vo_len} 字，{shot.seconds:g} 秒最多約 {limit} 字",
                    shot_idx=i,
                )
            )

        ost_len = spoken_length(shot.on_screen_text)
        if ost_len > s.on_screen_text_max_chars:
            issues.append(
                Issue(
                    level="warning",
                    code="text_too_long",
                    message=f"畫面字卡 {ost_len} 字，建議 {s.on_screen_text_max_chars} 字以內",
                    shot_idx=i,
                )
            )

        for field, label in (("voiceover", "配音"), ("on_screen_text", "字卡"), ("visual", "畫面")):
            for term in _find_terms(getattr(shot, field), banned):
                issues.append(
                    Issue(level="error", code="banned_term", message=f"{label}含禁用詞「{term}」", shot_idx=i)
                )

        if shot.source == "ai_generate":
            hits = _find_terms(shot.visual, ON_BODY_KEYWORDS)
            if hits:
                issues.append(
                    Issue(
                        level="warning",
                        code="on_body_ai",
                        message=f"畫面涉及上身穿著（{'、'.join(hits)}），AI 生成易失敗或廣告被拒，建議改真拍",
                        shot_idx=i,
                    )
                )

        unknown = [a for a in shot.asset_refs if a not in (product.assets or [])]
        if unknown:
            issues.append(
                Issue(
                    level="warning",
                    code="unknown_asset",
                    message=f"引用了不存在的素材：{'、'.join(unknown)}",
                    shot_idx=i,
                )
            )

    total = sum(sh.seconds for sh in shots)
    if abs(total - template.total_seconds) > 0.01:
        issues.append(
            Issue(
                level="error",
                code="total_seconds",
                message=f"鏡頭總長 {total:g} 秒，模板要求 {template.total_seconds} 秒",
            )
        )

    return issues
