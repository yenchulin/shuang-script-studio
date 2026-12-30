"""Deterministic offline provider so the app runs without AWS.
It builds a plausible script from the product data and template beats."""

import copy
from typing import Any

from .base import LLMResult, ModelSpec

HOOKS = {
    "痛點型": "鋼圈勒了一整天？",
    "情境型": "早上八點，通勤的你",
    "提問型": "內衣可以沒感覺嗎？",
    "反差型": "最好的內衣，是忘了它",
    "事實型": "無鋼圈，也能剛剛好",
}


class MockProvider:
    def __init__(self, spec: ModelSpec) -> None:
        # The model name only labels the output, so several mock profiles can be compared.
        self.model_id = spec.model or "mock"

    def generate_script(self, system: str, user: str, context: dict[str, Any]) -> LLMResult:
        data = self._build(context)
        return LLMResult(data=data, input_tokens=len(system) + len(user), output_tokens=len(str(data)))

    def _build(self, context: dict[str, Any]) -> dict[str, Any]:
        product = context["product"]
        template = context["template"]
        hook = context.get("hook_variant") or "痛點型"
        base = context.get("base_script")
        shot_idx = context.get("shot_idx")

        if base is not None:
            out = copy.deepcopy(base)
            for shot in out["shots"]:
                if shot_idx is None or shot["idx"] == shot_idx:
                    shot["on_screen_text"] = (shot.get("on_screen_text") or "")[:10] + "（改）"
            return out

        beats = template["beats"] or [{"name": "main", "seconds": template["total_seconds"]}]
        total = template["total_seconds"]
        # distribute seconds: use beat seconds if all given, else split evenly
        if all(b.get("seconds") for b in beats) and sum(b["seconds"] for b in beats) == total:
            secs = [b["seconds"] for b in beats]
        else:
            base_sec = total // len(beats)
            secs = [base_sec] * len(beats)
            secs[-1] += total - sum(secs)

        points = product.get("selling_points") or ["舒適"]
        scenario = (product.get("target_scenarios") or ["日常"])[0]
        assets = product.get("assets") or []
        shots = []
        for i, (beat, sec) in enumerate(zip(beats, secs), start=1):
            name = beat["name"]
            if i == 1:
                shot = dict(
                    source="ai_generate",
                    visual=f"{scenario}場景，女生輕鬆伸展，畫面明亮柔和（不露出內衣）",
                    camera="slow push-in",
                    on_screen_text=HOOKS.get(hook, HOOKS["痛點型"]),
                    voiceover=HOOKS.get(hook, HOOKS["痛點型"])[: int(sec * 4)],
                )
            elif i == len(beats):
                shot = dict(
                    source="template",
                    visual=f"品牌 Logo＋{product['name']} 價格卡 NT${product.get('price') or ''}",
                    camera="static",
                    on_screen_text="SHOP NOW",
                    voiceover="",
                )
            else:
                p = points[(i - 2) % len(points)]
                shot = dict(
                    source="ai_generate",
                    visual=f"{product['name']} 平拍於米白布面，微風吹動布料，展現「{p}」",
                    camera="macro slide",
                    on_screen_text=p,
                    voiceover=p,
                    asset_refs=assets[:1],
                )
            shots.append({"idx": i, "seconds": sec, "beat": name, **shot})

        return {
            "title": f"{product['name']}｜{hook}" + (f"（{self.model_id}）" if self.model_id != "mock" else ""),
            "hook_variant": hook,
            "shots": shots,
        }
