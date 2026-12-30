import json
from typing import Any

PROMPT_VERSION = "v1"


def _j(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2)


def build_system_prompt(
    brand: dict[str, Any],
    chars_per_second: float,
    feedback: dict[str, Any],
    examples: list[dict[str, Any]],
) -> str:
    parts = [
        "你是台灣電商品牌的短影音編劇與分鏡師。你的任務是根據產品資料與影片模板，寫出可以直接交給拍攝／AI 生成／剪輯執行的腳本與分鏡。",
        "",
        "## 品牌規範",
        f"品牌：{brand.get('brand_name', '')}",
        f"Slogan：{brand.get('slogan', '')}",
        f"語氣：{brand.get('tone', '')}",
        f"視覺風格：{brand.get('visual_style', '')}",
        f"品牌禁用詞：{'、'.join(brand.get('banned_words') or []) or '（無）'}",
        f"其他備註：{brand.get('notes', '')}",
        "",
        "## 硬性規則",
        "1. 使用台灣繁體中文、口語自然，避免中國大陸用語。",
        "2. 只能使用產品資料中的 selling_points 與 facts，不可編造規格、材質、數據或功效。",
        "3. 絕對不可出現產品的 forbidden_claims 與品牌禁用詞，也不可暗示醫療、矯正、塑身效果。",
        f"4. 配音語速約每秒 {chars_per_second:g} 字：每個鏡頭的配音字數不可超過「秒數 × {chars_per_second:g}」。",
        "5. 所有鏡頭秒數加總必須剛好等於模板總秒數。",
        "6. 每個鏡頭標註 source：",
        "   - ai_generate：AI 可生成的畫面——產品靜物、布料特寫、情境與氛圍（人物不露出內衣）。",
        "   - real_footage：任何人物穿著產品、上身效果、試穿動作，一律標 real_footage。",
        "   - template：價格卡、Logo、CTA 等程式套版畫面。",
        "7. 畫面字卡精簡，建議 16 字以內。",
        "8. asset_refs 只能引用產品資料 assets 清單中的檔名。",
        "9. visual 要具體到攝影師或 AI 能直接執行：場景、光線、主體、動作。",
    ]

    tag_counts = feedback.get("tag_counts") or {}
    notes = feedback.get("recent_notes") or []
    if tag_counts or notes:
        parts += ["", "## 過往審核回饋（請避免重犯）"]
        if tag_counts:
            parts.append(
                "常見退回原因："
                + "、".join(f"{k}（{v} 次）" for k, v in sorted(tag_counts.items(), key=lambda x: -x[1]))
            )
        for n in notes:
            parts.append(f"- {n}")

    if examples:
        parts += ["", "## 已核准的範例（參考風格與結構，不要照抄內容）"]
        for ex in examples:
            parts.append(_j(ex))

    parts += ["", "完成後呼叫 submit_script 工具提交結果。"]
    return "\n".join(parts)


def build_generate_prompt(
    product: dict[str, Any], template: dict[str, Any], hook_variant: str, instruction: str
) -> str:
    parts = [
        "## 產品資料",
        _j(product),
        "",
        "## 影片模板",
        _j(template),
        "",
        f"## 本次開場類型：{hook_variant}",
    ]
    if instruction:
        parts += ["", f"## 額外指示\n{instruction}"]
    parts += ["", "請寫出完整腳本與分鏡。"]
    return "\n".join(parts)


def build_regenerate_prompt(
    product: dict[str, Any],
    template: dict[str, Any],
    base_script: dict[str, Any],
    instruction: str,
    shot_idx: int | None,
) -> str:
    parts = [
        "## 產品資料",
        _j(product),
        "",
        "## 影片模板",
        _j(template),
        "",
        "## 目前版本",
        _j(base_script),
        "",
    ]
    if shot_idx is not None:
        parts.append(
            f"請只改寫第 {shot_idx} 個鏡頭，其餘鏡頭原封不動；改寫後的秒數維持不變。回傳完整腳本。"
        )
    else:
        parts.append("請根據指示改寫整支腳本，回傳完整腳本。")
    parts.append(f"## 修改指示\n{instruction or '整體再優化，讓開場更抓人、語氣更自然。'}")
    return "\n".join(parts)
