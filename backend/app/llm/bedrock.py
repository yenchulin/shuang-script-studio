"""Amazon Bedrock provider using the Converse API with a forced tool call
so the model always returns structured JSON."""

from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from ..config import get_settings
from .base import SCRIPT_TOOL_DESCRIPTION, SCRIPT_TOOL_NAME, SCRIPT_TOOL_SCHEMA, LLMError, LLMResult, ModelSpec


class BedrockProvider:
    def __init__(self, spec: ModelSpec) -> None:
        if not spec.model:
            raise LLMError("Bedrock 需要 model ID 或 inference profile")
        self.model_id = spec.model
        # Credentials come from the default boto3 chain:
        # IAM role (ECS/EC2/Lambda), AWS_PROFILE, or env vars.
        # base_url, if set, is used as the AWS region (e.g. ap-northeast-1).
        self.client = boto3.client(
            "bedrock-runtime",
            region_name=spec.base_url or get_settings().aws_region,
            config=Config(read_timeout=120, retries={"max_attempts": 3, "mode": "adaptive"}),
        )
        self.inference = {"maxTokens": spec.max_tokens}
        if spec.temperature is not None:
            self.inference["temperature"] = spec.temperature

    def generate_script(self, system: str, user: str, context: dict[str, Any]) -> LLMResult:
        try:
            resp = self.client.converse(
                modelId=self.model_id,
                system=[{"text": system}],
                messages=[{"role": "user", "content": [{"text": user}]}],
                inferenceConfig=self.inference,
                toolConfig={
                    "tools": [
                        {
                            "toolSpec": {
                                "name": SCRIPT_TOOL_NAME,
                                "description": SCRIPT_TOOL_DESCRIPTION,
                                "inputSchema": {"json": SCRIPT_TOOL_SCHEMA},
                            }
                        }
                    ],
                    "toolChoice": {"tool": {"name": SCRIPT_TOOL_NAME}},
                },
            )
        except (ClientError, BotoCoreError) as e:
            raise LLMError(f"Bedrock 呼叫失敗：{e}") from e

        usage = resp.get("usage", {})
        for block in resp.get("output", {}).get("message", {}).get("content", []):
            tool_use = block.get("toolUse")
            if tool_use and tool_use.get("name") == SCRIPT_TOOL_NAME:
                return LLMResult(
                    data=tool_use.get("input", {}),
                    input_tokens=usage.get("inputTokens"),
                    output_tokens=usage.get("outputTokens"),
                )
        raise LLMError(f"模型沒有回傳結構化腳本（stopReason={resp.get('stopReason')}）")
