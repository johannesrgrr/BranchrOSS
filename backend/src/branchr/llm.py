import os

import httpx
from fastapi import HTTPException, status

from branchr.context import ModelMessage


class OpenRouterClient:
    def __init__(self, api_key: str | None) -> None:
        self.api_key = api_key

    @classmethod
    def from_env(cls) -> "OpenRouterClient":
        return cls(api_key=os.getenv("OPENROUTER_API_KEY"))

    async def complete(self, model: str, messages: list[ModelMessage]) -> str:
        if not self.api_key:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="OPENROUTER_API_KEY is not configured.",
            )

        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://branchr.vercel.app",
                    "X-Title": "Branchr",
                },
                json={
                    "model": model,
                    "messages": messages,
                    "temperature": 0.4,
                },
            )

        if response.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OpenRouter request failed.",
            )

        payload = response.json()
        try:
            content = payload["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OpenRouter returned an unexpected response.",
            ) from exc

        if not isinstance(content, str) or not content.strip():
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OpenRouter returned an empty response.",
            )
        return content
