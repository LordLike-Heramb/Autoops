"""
Utility to check if Ollama is ready and the required model is available.
Called on AI service startup and before each diagnosis run.
"""
import asyncio
import logging
import os
import httpx

logger = logging.getLogger(__name__)

OLLAMA_URL   = os.getenv("OLLAMA_BASE_URL", "http://ollama:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL",    "llama3.2:3b")


async def wait_for_ollama(max_attempts: int = 20, delay: float = 10.0) -> bool:
    """
    Poll Ollama until it's ready. Returns True if ready, False if timed out.
    Called at AI service startup — Ollama may still be downloading the model.
    """
    for attempt in range(1, max_attempts + 1):
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                r = await client.get(f"{OLLAMA_URL}/api/tags")
                if r.status_code == 200:
                    models = [m["name"] for m in r.json().get("models", [])]
                    # Check if our model (or a prefix of it) is available
                    model_base = OLLAMA_MODEL.split(":")[0]
                    if any(model_base in m for m in models):
                        logger.info(f"✅  Ollama ready — model {OLLAMA_MODEL} available")
                        return True
                    else:
                        logger.info(f"⏳  Ollama up but model not ready yet (attempt {attempt}/{max_attempts}). Available: {models}")
        except Exception as e:
            logger.info(f"⏳  Waiting for Ollama... (attempt {attempt}/{max_attempts}): {e}")

        await asyncio.sleep(delay)

    logger.error(f"❌  Ollama not ready after {max_attempts} attempts")
    return False


async def is_ollama_ready() -> bool:
    """Quick single check — used before running a diagnosis."""
    try:
        async with httpx.AsyncClient(timeout=4) as client:
            r = await client.get(f"{OLLAMA_URL}/api/tags")
            return r.status_code == 200
    except Exception:
        return False
