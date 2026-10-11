"""
All HTTP callbacks from ai-service → gateway-service live here.
This keeps the LangGraph graph nodes clean — they just call these functions.
"""
import httpx
import logging
import os
from typing import Optional

logger = logging.getLogger(__name__)
GATEWAY_URL = os.getenv("GATEWAY_SERVICE_URL", "http://gateway-service:3000")
INTERNAL_SERVICE_KEY = os.getenv("INTERNAL_SERVICE_KEY", "")

_client: Optional[httpx.AsyncClient] = None

def _get_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(timeout=8)
    return _client

async def _post(path: str, body: dict):
    """POST to the gateway with internal service key. Errors are logged but never raised."""
    try:
        client = _get_client()
        headers = {"x-internal-service-key": os.getenv("INTERNAL_SERVICE_KEY", INTERNAL_SERVICE_KEY)}
        await client.post(f"{GATEWAY_URL}{path}", json=body, headers=headers)
    except Exception as e:
        logger.warning(f"Gateway callback failed [{path}]: {e}")


async def notify_state(incident_id: str, state: str, message: str = ""):
    """Broadcast a LangGraph state transition to the dashboard."""
    await _post("/api/internal/agent-update", {
        "incidentId": incident_id,
        "state": state,
        "message": message,
    })


async def stream_chunk(incident_id: str, chunk: str):
    """Stream a single LLM reasoning token to the dashboard."""
    await _post("/api/internal/agent-update", {
        "incidentId": incident_id,
        "chunk": chunk,
    })


async def notify_rca(incident_id: str, rca_summary: str):
    """Store the completed root cause analysis."""
    await _post("/api/internal/rca-ready", {
        "incidentId": incident_id,
        "rcaSummary": rca_summary,
    })


async def request_approval(incident_id: str, command: str, explanation: str, risk_level: str, nonce: str = "", expires_at: str = ""):
    """Tell the gateway to show the Approve/Override screen to the SRE."""
    await _post("/api/internal/approval-required", {
        "incidentId": incident_id,
        "command": command,
        "explanation": explanation,
        "riskLevel": risk_level,
        "nonce": nonce,
        "expiresAt": expires_at,
    })


async def notify_healed(incident_id: str):
    """Mark the incident as healed — gateway calculates durationMs from crashedAt."""
    await _post("/api/internal/incident-healed", {
        "incidentId": incident_id,
    })


async def notify_failed(incident_id: str, reason: str):
    """Mark the incident as failed."""
    await _post("/api/internal/incident-failed", {
        "incidentId": incident_id,
        "reason": reason,
    })


async def notify_confidence(incident_id: str, confidence: int):
    """Send AI confidence score to dashboard for display on pipeline node."""
    await _post("/api/internal/agent-update", {
        "incidentId": incident_id,
        "confidence": confidence,
    })
