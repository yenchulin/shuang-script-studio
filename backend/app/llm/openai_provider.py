"""OpenAI Chat Completions, also used for any OpenAI-compatible endpoint
(Gemini's OpenAI endpoint, OpenRouter, DeepSeek, Groq, local Ollama, Azure OpenAI...)
via `base_url`. A forced function call guarantees structured JSON."""

import json
from typing import Any

import openai

from .base import (
    SCRIPT_TOOL_DESCRIPTION,
    SCRIPT_TOOL_NAME,
    SCRIPT_TOOL_SCHEMA,
    LLMError,
    LLMResult,
    ModelSpec,
)


class OpenAIProvider:
    def __init__(self, spec: ModelSpec) -> None:
        if not spec.api_key:
            raise LLMError("沒有 API key：請確認模型設定的「API key 環境變數」已寫在伺服器的 .env")
        self.model_id = spec.model
        self.client = openai.OpenAI(
            api_key=spec.api_key,
            base_url=spec.base_url or None,
            timeout=120,
            max_retries=2,
        )
        self.max_tokens = spec.max_tokens
        self.temperature = spec.temperature
        self._send_temperature = spec.temperature is not None

    def _create(self, **kwargs):
        if self._send_temperature:
            try:
                return self.client.chat.completions.create(temperature=self.temperature, **kwargs)
            except openai.BadRequestError as e:
                # Some models only accept the default temperature.
                if "temperature" not in str(e):
                    raise
                self._send_temperature = False
        return self.client.chat.completions.create(**kwargs)

    def generate_script(self, system: str, user: str, context: dict[str, Any]) -> LLMResult:
        try:
            resp = self._create(
                model=self.model_id,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                max_completion_tokens=self.max_tokens,
                tools=[
                    {
                        "type": "function",
                        "function": {
                            "name": SCRIPT_TOOL_NAME,
                            "description": SCRIPT_TOOL_DESCRIPTION,
                            "parameters": SCRIPT_TOOL_SCHEMA,
                        },
                    }
                ],
                tool_choice={"type": "function", "function": {"name": SCRIPT_TOOL_NAME}},
            )
        except openai.OpenAIError as e:
            raise LLMError(f"OpenAI 呼叫失敗：{e}") from e

        choice = resp.choices[0]
        usage = resp.usage
        for call in choice.message.tool_calls or []:
            if call.type == "function" and call.function.name == SCRIPT_TOOL_NAME:
                try:
                    data = json.loads(call.function.arguments)
                except json.JSONDecodeError as e:
                    raise LLMError(f"模型回傳的 JSON 無法解析：{e}") from e
                return LLMResult(
                    data=data,
                    input_tokens=getattr(usage, "prompt_tokens", None),
                    output_tokens=getattr(usage, "completion_tokens", None),
                )
        raise LLMError(f"模型沒有回傳結構化腳本（finish_reason={choice.finish_reason}）")
