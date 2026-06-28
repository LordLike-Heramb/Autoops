import asyncio
import threading
from typing import Dict, Optional


class ApprovalStore:
    """
    Stores pending approval requests and their outcomes.
    The LangGraph pipeline calls wait_for_approval() which blocks until
    the SRE calls approve() or reject() via the API.
    """

    def __init__(self):
        self._events: Dict[str, threading.Event] = {}
        self._outcomes: Dict[str, dict] = {}

    def create_pending(self, incident_id: str):
        """Register a new pending approval. Call before emitting approval_required."""
        event = threading.Event()
        self._events[incident_id] = event
        self._outcomes[incident_id] = {"action": None, "command": None}

    def approve(self, incident_id: str, command: str):
        """SRE approved the fix. Unblock the waiting pipeline."""
        self._outcomes[incident_id] = {"action": "approved", "command": command}
        if incident_id in self._events:
            self._events[incident_id].set()

    def reject(self, incident_id: str):
        """SRE rejected the fix. Unblock the waiting pipeline."""
        self._outcomes[incident_id] = {"action": "rejected", "command": None}
        if incident_id in self._events:
            self._events[incident_id].set()

    def wait_for_approval(self, incident_id: str, timeout: int = 300) -> dict:
        """
        Block until SRE approves or rejects, or timeout (default 5 min).
        Returns {"action": "approved"|"rejected", "command": str|None}
        """
        event = self._events.get(incident_id)
        if event:
            fired = event.wait(timeout=timeout)
            if not fired:
                return {"action": "timeout", "command": None}
        return self._outcomes.get(incident_id, {"action": "timeout", "command": None})

    def get_state(self, incident_id: str) -> Optional[str]:
        outcome = self._outcomes.get(incident_id)
        if not outcome:
            return None
        return outcome.get("action") or "pending"

    def cleanup(self, incident_id: str):
        self._events.pop(incident_id, None)
        self._outcomes.pop(incident_id, None)


# Singleton
approval_store = ApprovalStore()
