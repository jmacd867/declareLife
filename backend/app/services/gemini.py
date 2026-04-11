import os
from google import genai
from google.genai import types

_client = None

def get_client() -> genai.Client:
    global _client
    if _client is None:
        _client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
    return _client

FLASH_MODEL = "gemini-2.5-flash-preview-04-17"
PRO_MODEL = "gemini-2.5-pro-preview-03-25"

async def generate(prompt: str, model: str = FLASH_MODEL, tools: list | None = None) -> str:
    client = get_client()
    config = types.GenerateContentConfig(
        temperature=0.2,
        max_output_tokens=2048,
    )
    if tools:
        config.tools = tools

    response = await client.aio.models.generate_content(
        model=model,
        contents=prompt,
        config=config,
    )
    return response.text or ""

async def generate_with_tools(
    prompt: str,
    tool_definitions: list[dict],
    model: str = FLASH_MODEL,
) -> types.GenerateContentResponse:
    client = get_client()
    gemini_tools = [types.Tool(function_declarations=tool_definitions)]
    response = await client.aio.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=0.2,
            max_output_tokens=4096,
            tools=gemini_tools,
        ),
    )
    return response
