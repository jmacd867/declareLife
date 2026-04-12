"""
ElevenLabs TTS service — thin wrapper around the v1 text-to-speech API.
Returns raw audio bytes (mp3) ready to stream back to the client.
"""
import os
import httpx

# Rachel — calm, clear, professional female voice
VOICE_ID = "21m00Tcm4TlvDq8ikWAM"

# eleven_multilingual_v2 is ElevenLabs' most capable v2 model;
# swap for "eleven_turbo_v2_5" if latency matters more than quality.
MODEL_ID = "eleven_multilingual_v2"

TTS_URL = f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}"


async def synthesize(text: str) -> bytes:
    """
    Convert text to speech via ElevenLabs and return raw MP3 bytes.

    Raises:
        RuntimeError: if ELEVENLABS_API_KEY is missing or the API call fails.
    """
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise RuntimeError("ELEVENLABS_API_KEY is not set")

    payload = {
        "text": text,
        "model_id": MODEL_ID,
        "voice_settings": {
            "stability": 0.55,
            "similarity_boost": 0.75,
            "style": 0.1,
            "use_speaker_boost": True,
        },
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            TTS_URL,
            headers={
                "xi-api-key": api_key,
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
            },
            json=payload,
        )

    if response.status_code != 200:
        raise RuntimeError(
            f"ElevenLabs API error {response.status_code}: {response.text}"
        )

    return response.content
