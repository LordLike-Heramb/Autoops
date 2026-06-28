from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

from routers import ai, health
from services.chroma_service import init_chroma
from utils.ollama_health import wait_for_ollama

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀  AI Service starting up...")

    # Wait for Ollama (model may still be downloading on first run)
    ollama_ready = await wait_for_ollama(max_attempts=30, delay=10.0)
    if not ollama_ready:
        logger.warning("⚠  Ollama not ready — diagnosis will fail until it becomes available")

    # Init ChromaDB + seed knowledge base if empty
    await init_chroma()

    logger.info("✅  AI Service ready")
    yield
    logger.info("👋  AI Service shutting down")


app = FastAPI(
    title="AutoOps AI Service",
    description="LangGraph autonomous diagnosis and remediation engine",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(ai.router,     prefix="/api/ai")
