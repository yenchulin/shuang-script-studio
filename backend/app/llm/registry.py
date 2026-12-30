"""Maps provider names to implementations and caches instances per ModelSpec."""

from dataclasses import dataclass
from functools import lru_cache
from typing import Callable

from .base import LLMError, LLMProvider, ModelSpec


@dataclass(frozen=True)
class ProviderInfo:
    label: str
    needs_api_key: bool
    base_url_hint: str
    model_hint: str
    factory: Callable[[ModelSpec], LLMProvider]


def _openai(spec: ModelSpec) -> LLMProvider:
    from .openai_provider import OpenAIProvider

    return OpenAIProvider(spec)


def _anthropic(spec: ModelSpec) -> LLMProvider:
    from .anthropic_provider import AnthropicProvider

    return AnthropicProvider(spec)


def _bedrock(spec: ModelSpec) -> LLMProvider:
    from .bedrock import BedrockProvider

    return BedrockProvider(spec)


def _mock(spec: ModelSpec) -> LLMProvider:
    from .mock import MockProvider

    return MockProvider(spec)


PROVIDERS: dict[str, ProviderInfo] = {
    "openai": ProviderInfo(
        label="OpenAI／相容 API",
        needs_api_key=True,
        base_url_hint="留空 = OpenAI 官方。填相容端點可接 Gemini、OpenRouter、DeepSeek、Ollama 等",
        model_hint="模型名稱，照服務商後台顯示的填",
        factory=_openai,
    ),
    "anthropic": ProviderInfo(
        label="Anthropic（Claude）",
        needs_api_key=True,
        base_url_hint="通常留空",
        model_hint="Claude 模型名稱，照 Anthropic Console 顯示的填",
        factory=_anthropic,
    ),
    "bedrock": ProviderInfo(
        label="Amazon Bedrock",
        needs_api_key=False,
        base_url_hint="AWS 區域，例如 ap-northeast-1（留空用伺服器預設）",
        model_hint="Bedrock model ID 或 inference profile",
        factory=_bedrock,
    ),
    "mock": ProviderInfo(
        label="Mock（離線測試，不花錢）",
        needs_api_key=False,
        base_url_hint="不需要",
        model_hint="隨便取名，只用來區分",
        factory=_mock,
    ),
}


@lru_cache(maxsize=32)
def get_provider(spec: ModelSpec) -> LLMProvider:
    info = PROVIDERS.get(spec.provider)
    if not info:
        raise LLMError(f"不支援的 provider：{spec.provider}")
    return info.factory(spec)
