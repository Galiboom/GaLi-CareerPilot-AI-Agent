import json
from typing import Any

import httpx

from ..config import get_settings


settings = get_settings()


async def call_openai_compatible_json(system: str, user: str, schema_name: str) -> dict[str, Any] | None:
    if not settings.openai_compatible_api_key:
        return None
    url = settings.openai_compatible_base_url.rstrip("/") + "/v1/chat/completions"
    payload = {
        "model": settings.openai_compatible_model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "response_format": {"type": "json_object"},
    }
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post(
            url,
            headers={"Authorization": f"Bearer {settings.openai_compatible_api_key}"},
            json=payload,
        )
        response.raise_for_status()
    content = response.json()["choices"][0]["message"]["content"]
    data = json.loads(content)
    if not isinstance(data, dict):
        raise ValueError(f"{schema_name} must be a JSON object")
    return data
