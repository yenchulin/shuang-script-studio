"""Anthropic Messages API (Claude) with a forced tool call for structured JSON."""

from typing import Any

import anthropic

from .base import (
    SCRIPT_TOOL_DESCRIPTION,
    SCRIPT_TOOL_NAME,
    SCRIPT_TOOL_SCHEMA,
    LLMError,
    LLMResult,
    ModelSpec,
)


class AnthropicProvider:
    def __init__(self, spec: ModelSpec) -> None:
        if not spec.api_key:
            raise LLMError("沒有 API key：請確認模型設定的「API key 環境變數」已寫在伺服器的 .env")
        self.model_id = spec.model
        self.client = anthropic.Anthropic(
            api_key=spec.api_key,
            base_url=spec.base_url or None,
            timeout=120,
            max_retries=2,
        )
        self.max_tokens = spec.max_tokens
        # temperature is left at the model default: recent Claude models manage sampling themselves.

    def generate_script(self, system: str, user: str, context: dict[str, Any]) -> LLMResult:
        try:
            resp = self.client.messages.create(
                model=self.model_id,
                max_tokens=self.max_tokens,
                system=system,
                messages=[{"role": "user", "content": user}],
                tools=[
                    {
                        "name": SCRIPT_TOOL_NAME,
                        "description": SCRIPT_TOOL_DESCRIPTION,
                        "input_schema": SCRIPT_TOOL_SCHEMA,
                    }
                ],
                tool_choice={"type": "tool", "name": SCRIPT_TOOL_NAME},
            )
        except anthropic.AnthropicError as e:
            raise LLMError(f"Anthropic 呼叫失敗：{e}") from e

        for block in resp.content:
            if getattr(block, "type", None) == "tool_use" and block.name == SCRIPT_TOOL_NAME:
                return LLMResult(
                    data=dict(block.input),
                    input_tokens=getattr(resp.usage, "input_tokens", None),
                    output_tokens=getattr(resp.usage, "output_tokens", None),
                )
        raise LLMError(f"模型沒有回傳結構化腳本（stop_reason={resp.stop_reason}）")
