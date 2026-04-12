import os
import json
import tempfile
from google import genai
from google.genai import types

_client = None

def _setup_vertex_credentials():
    """Write GOOGLE_APPLICATION_CREDENTIALS_JSON to a temp file if set.
    Always takes precedence over GOOGLE_APPLICATION_CREDENTIALS file path."""
    json_str = os.getenv("GOOGLE_APPLICATION_CREDENTIALS_JSON")
    if json_str:
        try:
            json.loads(json_str)  # validate before writing
            tmp = tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False)
            tmp.write(json_str)
            tmp.flush()
            os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = tmp.name
        except json.JSONDecodeError as e:
            print(f"[gemini] GOOGLE_APPLICATION_CREDENTIALS_JSON is invalid JSON: {e}")

def get_client() -> genai.Client:
    global _client
    if _client is None:
        _setup_vertex_credentials()
        _client = genai.Client(
            vertexai=True,
            project=os.getenv("GOOGLE_CLOUD_PROJECT", "declare-life"),
            location=os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1"),
        )
    return _client

FLASH_MODEL = "gemini-2.5-flash"
PRO_MODEL = "gemini-2.5-flash"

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