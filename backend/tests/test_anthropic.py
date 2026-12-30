"""Checks the Anthropic Messages request shape and parsing with a mocked HTTP transport."""

import json

import anthropic
import httpx2 as httpx
import pytest

from app.llm import LLMError, ModelSpec
from app.llm.anthropic_provider import AnthropicProvider

SCRIPT = {"title": "t", "hook_variant": "痛點型", "shots": [{"idx": 1, "seconds": 3, "source": "template", "visual": "v"}]}


def _provider(handler):
    p = AnthropicProvider(ModelSpec(provider="anthropic", model="claude-test", api_key="sk-ant-test", temperature=0.7))
    p.client = anthropic.Anthropic(
        api_key="sk-ant-test", http_client=httpx.Client(transport=httpx.MockTransport(handler)), max_retries=0
    )
    return p


def _message(content):
    return {
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-test",
        "content": content, "stop_reason": "tool_use", "stop_sequence": None,
        "usage": {"input_tokens": 3, "output_tokens": 4},
    }


def test_forced_tool_use():
    seen = {}

    def handler(req):
        seen.update(json.loads(req.content))
        return httpx.Response(200, json=_message([{"type": "tool_use", "id": "t1", "name": "submit_script", "input": SCRIPT}]))

    r = _provider(handler).generate_script("sys", "user", {})
    assert r.data == SCRIPT and (r.input_tokens, r.output_tokens) == (3, 4)
    assert seen["tool_choice"] == {"type": "tool", "name": "submit_script"}
    assert seen["system"] == "sys" and seen["model"] == "claude-test"
    assert seen["tools"][0]["input_schema"]["required"] == ["title", "hook_variant", "shots"]
    assert "temperature" not in seen


def test_no_tool_use_raises():
    p = _provider(lambda req: httpx.Response(200, json=_message([{"type": "text", "text": "hi"}])))
    with pytest.raises(LLMError):
        p.generate_script("s", "u", {})
