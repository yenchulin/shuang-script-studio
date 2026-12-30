"""The LLM interface.

Every provider (OpenAI, Anthropic, Bedrock, mock, ...) implements `LLMProvider`.
Which provider/model is used is decided by a ModelProfile row that the team edits
in the UI; `registry.get_provider(spec)` turns that into a provider instance.

To add a new provider:
  1. write a class with `generate_script(system, user, context) -> LLMResult`
  2. register it in registry.PROVIDERS
"""

from dataclasses import dataclass, field
from typing import Any, Protocol

# JSON schema the model must fill via a forced tool/function call.
SCRIPT_TOOL_NAME = "submit_script"
SCRIPT_TOOL_DESCRIPTION = "提交完成的影片腳本與分鏡"
SCRIPT_TOOL_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "description": "內部識別用的短標題"},
        "hook_variant": {"type": "string", "description": "開場類型，例如 痛點型"},
        "shots": {
            "type": "array",
            "minItems": 1,
            "items": {
                "type": "object",
                "properties": {
                    "idx": {"type": "integer", "description": "從 1 開始的鏡頭編號"},
                    "seconds": {"type": "number", "description": "鏡頭秒數"},
                    "source": {
                        "type": "string",
                        "enum": ["ai_generate", "real_footage", "template"],
                        "description": "ai_generate=AI 生成；real_footage=真人/實拍；template=程式套版（價格卡、Logo、CTA）",
                    },
                    "beat": {"type": "string", "description": "對應模板的段落名稱"},
                    "visual": {"type": "string", "description": "畫面描述，具體可執行"},
                    "camera": {"type": "string", "description": "鏡頭運動，例如 slow push-in"},
                    "on_screen_text": {"type": "string", "description": "畫面字卡"},
                    "voiceover": {"type": "string", "description": "配音文字，可為空"},
                    "asset_refs": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "引用的產品素材檔名，只能用提供的清單",
                    },
                },
                "required": ["idx", "seconds", "source", "visual"],
            },
        },
    },
    "required": ["title", "hook_variant", "shots"],
}


class LLMError(RuntimeError):
    pass


@dataclass(frozen=True)
class ModelSpec:
    """Everything needed to build a provider. Built from a ModelProfile row."""

    provider: str  # key in registry.PROVIDERS
    model: str
    api_key: str = ""  # resolved from the env var named on the profile; never stored in DB
    base_url: str = ""
    temperature: float | None = None  # None = provider default
    max_tokens: int = 4000


@dataclass
class LLMResult:
    data: dict[str, Any]  # matches SCRIPT_TOOL_SCHEMA (validated later)
    input_tokens: int | None = None
    output_tokens: int | None = None
    raw_meta: dict[str, Any] = field(default_factory=dict)


class LLMProvider(Protocol):
    model_id: str

    def generate_script(self, system: str, user: str, context: dict[str, Any]) -> LLMResult:
        """`context` carries structured data (product, template, hook_variant, base_script, shot_idx)
        so providers that don't call a real model (mock) can still produce something sensible."""
        ...
