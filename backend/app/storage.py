"""S3 presigned URLs for product assets. Files never pass through the API server."""

import re
import uuid
from functools import lru_cache

import boto3
from botocore.config import Config

from .config import get_settings


def enabled() -> bool:
    return bool(get_settings().s3_bucket)


@lru_cache
def _client():
    s = get_settings()
    return boto3.client("s3", region_name=s.aws_region, config=Config(signature_version="s3v4"))


def _safe_name(filename: str) -> str:
    name = re.sub(r"[^\w.\-]", "_", filename)[-80:]
    return name or "file"


def presign_upload(sku: str, filename: str, content_type: str) -> dict:
    s = get_settings()
    key = f"{s.s3_prefix}{_safe_name(sku)}/{uuid.uuid4().hex[:8]}_{_safe_name(filename)}"
    url = _client().generate_presigned_url(
        "put_object",
        Params={"Bucket": s.s3_bucket, "Key": key, "ContentType": content_type},
        ExpiresIn=900,
    )
    return {"key": key, "upload_url": url}


def presign_get(key: str) -> str:
    s = get_settings()
    return _client().generate_presigned_url(
        "get_object", Params={"Bucket": s.s3_bucket, "Key": key}, ExpiresIn=3600
    )
