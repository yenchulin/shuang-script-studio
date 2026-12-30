"""Checks the Bedrock Converse request shape against botocore's real API model (no network)."""

from botocore.stub import ANY, Stubber


def test_bedrock_converse_tool_call(monkeypatch):
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "x")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "x")
    from app.llm import ModelSpec
    from app.llm.bedrock import BedrockProvider

    p = BedrockProvider(ModelSpec(provider="bedrock", model="test-model", base_url="ap-northeast-1", temperature=0.5))
    script = {"title": "t", "hook_variant": "痛點型", "shots": [{"idx": 1, "seconds": 3, "source": "template", "visual": "v"}]}
    with Stubber(p.client) as stub:
        stub.add_response(
            "converse",
            {
                "output": {"message": {"role": "assistant", "content": [
                    {"toolUse": {"toolUseId": "1", "name": "submit_script", "input": script}}
                ]}},
                "stopReason": "tool_use",
                "usage": {"inputTokens": 5, "outputTokens": 7, "totalTokens": 12},
                "metrics": {"latencyMs": 1},
            },
            {
                "modelId": "test-model", "system": ANY, "messages": ANY, "toolConfig": ANY,
                "inferenceConfig": {"maxTokens": 4000, "temperature": 0.5},
            },
        )
        r = p.generate_script("sys", "user", {})
    assert r.data == script and (r.input_tokens, r.output_tokens) == (5, 7)
