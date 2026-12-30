"""Checks the OpenAI request shape and response parsing with a mocked HTTP transport (no network)."""

import json

import httpx
import openai
import pytest



@pytest.fixture()
def provider():
    from app.llm import ModelSpec
    from app.llm.openai_provider import OpenAIProvider

    return OpenAIProvider(ModelSpec(provider="openai", model="test-model", api_key="sk-test", temperature=0.8))


def _use_transport(p, handler):
    p.client = openai.OpenAI(api_key="sk-test", http_client=httpx.Client(transport=httpx.MockTransport(handler)), max_retries=0)


SCRIPT = {"title": "t", "hook_variant": "痛點型", "shots": [{"idx": 1, "seconds": 3, "source": "template", "visual": "v"}]}


def _completion(args: str) -> dict:
    return {
        "id": "c1", "object": "chat.completion", "created": 0, "model": "test-model",
        "choices": [{
            "index": 0, "finish_reason": "stop",
            "message": {"role": "assistant", "content": None, "tool_calls": [
                {"id": "call_1", "type": "function", "function": {"name": "submit_script", "arguments": args}}
            ]},
        }],
        "usage": {"prompt_tokens": 11, "completion_tokens": 22, "total_tokens": 33},
    }


def test_forced_function_call(provider):
    seen = {}

    def handler(req: httpx.Request):
        seen.update(json.loads(req.content))
        return httpx.Response(200, json=_completion(json.dumps(SCRIPT, ensure_ascii=False)))

    _use_transport(provider, handler)
    r = provider.generate_script("sys", "user", {})
    assert r.data == SCRIPT and r.input_tokens == 11 and r.output_tokens == 22
    assert seen["model"] == "test-model"
    assert seen["tool_choice"] == {"type": "function", "function": {"name": "submit_script"}}
    assert seen["messages"][0] == {"role": "system", "content": "sys"}
    assert "temperature" in seen


def test_retries_without_temperature(provider):
    calls = []

    def handler(req: httpx.Request):
        body = json.loads(req.content)
        calls.append(body)
        if "temperature" in body:
            return httpx.Response(400, json={"error": {"message": "Unsupported value: 'temperature'", "type": "invalid_request_error"}})
        return httpx.Response(200, json=_completion(json.dumps(SCRIPT)))

    _use_transport(provider, handler)
    assert provider.generate_script("s", "u", {}).data == SCRIPT
    assert len(calls) == 2 and "temperature" not in calls[1]


def test_bad_json_raises(provider):
    from app.llm import LLMError

    _use_transport(provider, lambda req: httpx.Response(200, json=_completion("{not json")))
    with pytest.raises(LLMError):
        provider.generate_script("s", "u", {})


def test_no_temperature_when_unset():
    from app.llm import ModelSpec
    from app.llm.openai_provider import OpenAIProvider

    p = OpenAIProvider(ModelSpec(provider="openai", model="m", api_key="k"))
    seen = {}

    def handler(req):
        seen.update(json.loads(req.content))
        return httpx.Response(200, json=_completion(json.dumps(SCRIPT)))

    _use_transport(p, handler)
    p.generate_script("s", "u", {})
    assert "temperature" not in seen


def test_missing_key_raises():
    from app.llm import LLMError, ModelSpec
    from app.llm.openai_provider import OpenAIProvider

    with pytest.raises(LLMError):
        OpenAIProvider(ModelSpec(provider="openai", model="m", api_key=""))
