from fastapi import APIRouter
import httpx
import os

router = APIRouter()


@router.get("/health")
async def health_check():
    """Check this service + Ollama + ChromaDB connectivity."""
    status = {"service": "ai-service", "status": "ok", "dependencies": {}}

    # Check Ollama
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            r = await client.get(f"{os.getenv('OLLAMA_BASE_URL', 'http://ollama:11434')}/api/tags")
            status["dependencies"]["ollama"] = "ok" if r.status_code == 200 else "degraded"
    except Exception as e:
        status["dependencies"]["ollama"] = f"unreachable: {str(e)}"

    # Check ChromaDB
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            host = os.getenv("CHROMA_HOST", "chromadb")
            port = os.getenv("CHROMA_PORT", "8000")
            r = await client.get(f"http://{host}:{port}/api/v1/heartbeat")
            status["dependencies"]["chromadb"] = "ok" if r.status_code == 200 else "degraded"
    except Exception as e:
        status["dependencies"]["chromadb"] = f"unreachable: {str(e)}"

    return status
