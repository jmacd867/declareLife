import os
from openai import AsyncOpenAI

_client = None

SCHEDULING_MODEL = "mistralai/Mistral-7B-Instruct-v0.3"


def get_client() -> AsyncOpenAI:
    global _client
    if _client is None:
        _client = AsyncOpenAI(
            base_url="https://api.featherless.ai/v1",
            api_key=os.getenv("FEATHERLESS_API_KEY"),
        )
    return _client


async def generate(prompt: str, model: str = SCHEDULING_MODEL) -> str:
    client = get_client()
    response = await client.chat.completions.create(
        model=model,
        max_tokens=1024,
        messages=[
            {"role": "system", "content": "You are a scheduling optimization assistant."},
            {"role": "user", "content": prompt},
        ],
    )
    return response.choices[0].message.content or ""
