from fastapi import APIRouter, BackgroundTasks, HTTPException, Header, Depends, status
from pydantic import BaseModel
from typing import Optional
import logging
import os

from agents.graph import run_diagnosis_graph
from services.approval_store import approval_store

logger = logging.getLogger(__name__)

async def verify_internal_auth(x_internal_service_key: Optional[str] = Header(None)):
    expected = os.getenv("INTERNAL_SERVICE_KEY")
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="INTERNAL_SERVICE_KEY not configured on AI service",
        )
    if not x_internal_service_key or x_internal_service_key != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized internal service request",
        )

router = APIRouter(dependencies=[Depends(verify_internal_auth)])

# ─── Request / Response Models ────────────────────────────────────────────────

class CrashPayload(BaseModel):
    incidentId: str
    containerId: str
    containerName: str
    exitCode: int
    stderrLogs: str

class ApprovePayload(BaseModel):
    command: str
    nonce: Optional[str] = None

class RejectPayload(BaseModel):
    nonce: Optional[str] = None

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
    try:
        approval_store.approve(incident_id, payload.command, nonce=payload.nonce)
        return {"ok": True}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reject/{incident_id}")
async def reject(incident_id: str, payload: Optional[RejectPayload] = None):
    """
    Called by the gateway when the SRE rejects the proposed fix.
    Signals the LangGraph pipeline to abort.
    """
    logger.info(f"❌  SRE rejected fix for incident {incident_id}")
    try:
        nonce = payload.nonce if payload else None
        approval_store.reject(incident_id, nonce=nonce)
        return {"ok": True}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/knowledge/seed")
async def seed_knowledge(background_tasks: BackgroundTasks):
    """Seed ChromaDB with SRE playbooks and synthetic incidents."""
    from rag import seed_knowledge_base
    background_tasks.add_task(seed_knowledge_base)
    return {"ok": True, "message": "Seeding started in background"}


@router.get("/status/{incident_id}")
async def get_status(incident_id: str):
    """Check if an incident is waiting for approval."""
    state = approval_store.get_state(incident_id)
    return {"incidentId": incident_id, "state": state}
