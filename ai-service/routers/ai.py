from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel
from typing import Optional
import logging

from agents.graph import run_diagnosis_graph
from services.approval_store import approval_store

logger = logging.getLogger(__name__)
router = APIRouter()

# ─── Request / Response Models ────────────────────────────────────────────────

class CrashPayload(BaseModel):
    incidentId: str
    containerId: str
    containerName: str
    exitCode: int
    stderrLogs: str

class ApprovePayload(BaseModel):
    command: str

# ─── Routes ───────────────────────────────────────────────────────────────────

@router.post("/analyze")
async def analyze(payload: CrashPayload, background_tasks: BackgroundTasks):
    """
    Receives a crash payload from the gateway and starts the LangGraph
    diagnosis pipeline in the background so we can return immediately.
    """
    logger.info(f"🔍  Starting diagnosis for incident {payload.incidentId} — container: {payload.containerName}")
    background_tasks.add_task(run_diagnosis_graph, payload.dict())
    return {"ok": True, "incidentId": payload.incidentId, "message": "Diagnosis started"}


@router.post("/approve/{incident_id}")
async def approve(incident_id: str, payload: ApprovePayload):
    """
    Called by the gateway when the SRE approves (or edits) the proposed fix.
    Signals the waiting LangGraph pipeline to proceed with execution.
    """
    logger.info(f"✅  SRE approved fix for incident {incident_id}: {payload.command}")
    approval_store.approve(incident_id, payload.command)
    return {"ok": True}


@router.post("/reject/{incident_id}")
async def reject(incident_id: str):
    """
    Called by the gateway when the SRE rejects the proposed fix.
    Signals the LangGraph pipeline to abort.
    """
    logger.info(f"❌  SRE rejected fix for incident {incident_id}")
    approval_store.reject(incident_id)
    return {"ok": True}


@router.post("/knowledge/seed")
async def seed_knowledge(background_tasks: BackgroundTasks):
    """Seed ChromaDB with SRE playbooks and synthetic incidents."""
    from services.chroma_service import seed_knowledge_base
    background_tasks.add_task(seed_knowledge_base)
    return {"ok": True, "message": "Seeding started in background"}


@router.get("/status/{incident_id}")
async def get_status(incident_id: str):
    """Check if an incident is waiting for approval."""
    state = approval_store.get_state(incident_id)
    return {"incidentId": incident_id, "state": state}
