"""
LangGraph State Machine — AutoOps Autonomous Diagnosis & Remediation

Flow:
  INGESTING → RETRIEVING_CONTEXT → INVESTIGATING → FORMULATING_FIX
    ├─ LOW risk  → auto_approve → EXECUTING → VERIFYING → REPORTING_SUCCESS
    └─ HIGH risk → human_gate  ──┘              │
                                                └─ ERROR_HANDLING (on failure)
"""

import asyncio
import logging
import os
import shlex
from typing import TypedDict, Optional, Annotated
import operator

import docker
import httpx
from langgraph.graph import StateGraph, END

from rag                      import rag_model, retrieve_context, check_incident_data
from services.approval_store  import approval_store
from services import gateway_service as gw
from agents.prompts import INVESTIGATION_PROMPT, FIX_FORMULATION_PROMPT

logger = logging.getLogger(__name__)

OLLAMA_URL   = os.getenv("OLLAMA_BASE_URL", "http://ollama:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL",    "llama3.2:3b")
DOCKER_HOST  = os.getenv("DOCKER_HOST",     "unix:///var/run/docker.sock")

# Commands that are safe to auto-execute without human approval
AUTO_APPROVE_PREFIXES = ("docker restart",)


# ─── State Schema ─────────────────────────────────────────────────────────────

class AgentState(TypedDict):
    incident_id:     str
    container_id:    str
    container_name:  str
    exit_code:       int
    stderr_logs:     str
    rag_context:     str
    rca_summary:     str
    proposed_fix:    str
    fix_explanation: str
    risk_level:      str
    confidence:      Optional[int]
    approved_command: Optional[str]
    error:           Optional[str]
    reasoning_chunks: Annotated[list, operator.add]


# ─── Ollama streaming helper ───────────────────────────────────────────────────

class LLMServiceError(Exception):
    """Raised when Ollama inference or connectivity fails."""
    pass


async def call_ollama_streaming(prompt: str, incident_id: str) -> str:
    """
    Call Ollama with streaming enabled.
    Each token is forwarded to the dashboard in real-time.
    Raises LLMServiceError on connectivity or model failures.
    """
    full_response = ""
    try:
        import json
        async with httpx.AsyncClient(timeout=180) as client:
            async with client.stream(
                "POST",
                f"{OLLAMA_URL}/api/generate",
                json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": True},
            ) as resp:
                if resp.status_code != 200:
                    raise LLMServiceError(f"Ollama returned HTTP {resp.status_code}")
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        data  = json.loads(line)
                        chunk = data.get("response", "")
                        if chunk:
                            full_response += chunk
                            await gw.stream_chunk(incident_id, chunk)
                    except json.JSONDecodeError:
                        pass
    except httpx.ConnectError as e:
        msg = "Ollama unreachable — ensure Ollama container is running and healthy"
        await gw.stream_chunk(incident_id, f"[{msg}]")
        raise LLMServiceError(msg) from e
    except LLMServiceError:
        raise
    except Exception as e:
        msg = f"LLM inference error: {e}"
        logger.error(msg)
        raise LLMServiceError(msg) from e

    if not full_response.strip():
        raise LLMServiceError("Ollama generated empty response")
    return full_response.strip()


# ─── Graph Nodes ──────────────────────────────────────────────────────────────

async def node_ingesting(state: AgentState) -> AgentState:
    await gw.notify_state(state["incident_id"], "INGESTING",
                          f"Crash detected for {state['container_name']} — exit code {state['exit_code']}")
    return state


async def node_retrieving_context(state: AgentState) -> AgentState:
    await gw.notify_state(state["incident_id"], "RETRIEVING_CONTEXT",
                          "Searching knowledge base for similar incidents...")
    try:
        # Trigger RAG model incident data check and context retrieval
        rag_result = await rag_model.check_incident_data(
            container_name=state["container_name"],
            exit_code=state["exit_code"],
            stderr_logs=state["stderr_logs"],
            n_results=3,
        )
        context = rag_result["rag_context"]
    except Exception as e:
        logger.error(f"RAG retrieval failed: {e}")
        context = "[Knowledge base unavailable]"

    await gw.notify_state(state["incident_id"], "RETRIEVING_CONTEXT",
                          "Relevant context retrieved from knowledge base ✓")
    return {**state, "rag_context": context}


async def node_investigating(state: AgentState) -> AgentState:
    await gw.notify_state(state["incident_id"], "INVESTIGATING",
                          "Analysing crash logs with local LLM...")

    prompt = INVESTIGATION_PROMPT.format(
        container_name=state["container_name"],
        exit_code=state["exit_code"],
        stderr_logs=state["stderr_logs"][-3000:],
        rag_context=state["rag_context"],
    )

    try:
        rca = await call_ollama_streaming(prompt, state["incident_id"])
    except LLMServiceError as err:
        return {**state, "error": f"Root cause investigation failed: {err}"}

    # Persist RCA to MongoDB via gateway
    await gw.notify_rca(state["incident_id"], rca)
    await gw.notify_state(state["incident_id"], "INVESTIGATING",
                          "Root cause identified ✓")
    return {**state, "rca_summary": rca}


async def node_formulating_fix(state: AgentState) -> AgentState:
    await gw.notify_state(state["incident_id"], "FORMULATING_FIX",
                          "Synthesising safe remediation command...")

    prompt = FIX_FORMULATION_PROMPT.format(
        container_name=state["container_name"],
        exit_code=state["exit_code"],
        rca_summary=state["rca_summary"],
    )

    try:
        raw = await call_ollama_streaming(prompt, state["incident_id"])
    except LLMServiceError as err:
        return {**state, "error": f"Fix synthesis failed: {err}"}

    # Parse structured response
    command     = f"docker restart {state['container_name']}"
    explanation = "Restarting container as remediation measure."
    risk        = "HIGH"  # default HIGH — safer
    confidence  = 50      # default mid confidence

    for line in raw.split("\n"):
        stripped = line.strip()
        if stripped.startswith("COMMAND:"):
            command = stripped.removeprefix("COMMAND:").strip()
        elif stripped.startswith("EXPLANATION:"):
            explanation = stripped.removeprefix("EXPLANATION:").strip()
        elif stripped.startswith("RISK:"):
            val = stripped.removeprefix("RISK:").strip().upper()
            risk = val if val in ("LOW", "HIGH") else "HIGH"
        elif stripped.startswith("CONFIDENCE:"):
            try:
                confidence = max(0, min(100, int(stripped.removeprefix("CONFIDENCE:").strip())))
            except ValueError:
                confidence = 50

    # Deterministic policy evaluation outside the LLM
    from services.command_policy import evaluate_command_risk
    eval_risk, eval_explanation = evaluate_command_risk(
        command_str=command,
        incident_container=state["container_name"],
        model_risk=risk,
        confidence=confidence,
        stderr_logs=state.get("stderr_logs", ""),
        exit_code=state.get("exit_code"),
    )
    risk = eval_risk
    if eval_explanation and eval_risk == "HIGH":
        explanation = f"{explanation} ({eval_explanation})" if explanation else eval_explanation

    await gw.notify_state(state["incident_id"], "FORMULATING_FIX",
                          f"Fix ready — risk: {risk} · confidence: {confidence}% ✓")
    # Broadcast confidence score to dashboard
    await gw.notify_confidence(state["incident_id"], confidence)
    return {**state, "proposed_fix": command, "fix_explanation": explanation, "risk_level": risk, "confidence": confidence}


async def node_auto_approve(state: AgentState) -> AgentState:
    """LOW risk — proceed without human input."""
    await gw.notify_state(state["incident_id"], "EXECUTING_REMEDIATION",
                          f"Auto-approved (low risk) → {state['proposed_fix']}")
    return {**state, "approved_command": state["proposed_fix"]}


async def node_human_gate(state: AgentState) -> AgentState:
    """HIGH risk — pause and wait for SRE approval (up to 5 minutes)."""
    await gw.notify_state(state["incident_id"], "FORMULATING_FIX",
                          "⚠ High-risk command — waiting for SRE approval...")

    import secrets
    from datetime import datetime, timezone, timedelta
    nonce = secrets.token_hex(16)
    expires_at = (datetime.now(timezone.utc) + timedelta(seconds=300)).isoformat()

    # Register pending with nonce BEFORE notifying (avoid race)
    approval_store.create_pending(
        state["incident_id"],
        nonce=nonce,
        proposed_command=state.get("proposed_fix", ""),
    )

    await gw.request_approval(
        state["incident_id"],
        state["proposed_fix"],
        state["fix_explanation"],
        state["risk_level"],
        nonce=nonce,
        expires_at=expires_at,
    )

    # Wait in worker thread so FastAPI asyncio event loop remains non-blocking
    result = await asyncio.to_thread(approval_store.wait_for_approval, state["incident_id"], 300)
    approval_store.cleanup(state["incident_id"])

    if result["action"] in ("rejected", "timeout"):
        reason = "SRE rejected the fix" if result["action"] == "rejected" else "Approval timed out after 5 minutes"
        return {**state, "approved_command": None, "error": reason}

    cmd = result["command"] or state["proposed_fix"]
    await gw.notify_state(state["incident_id"], "EXECUTING_REMEDIATION",
                          f"SRE approved → executing: {cmd}")
    return {**state, "approved_command": cmd}


def _sync_execute_docker(client: docker.DockerClient, cmd_str: str, incident_container_name: str):
    from services.command_policy import parse_docker_command
    parsed = parse_docker_command(cmd_str, default_target=incident_container_name)
    if not parsed.is_valid:
        raise ValueError(f"Security policy rejected command: {parsed.error}")

    container = client.containers.get(parsed.target)
    action = parsed.verb
    opts = parsed.options

    if action == "restart":
        container.restart(timeout=opts.get("timeout", 15))
    elif action == "stop":
        container.stop(timeout=opts.get("timeout", 15))
    elif action == "start":
        container.start()
    elif action == "update":
        update_kwargs = {}
        if "memory" in opts:
            update_kwargs["mem_limit"] = opts["memory"]
        container.update(**update_kwargs)
    else:
        raise ValueError(f"Action '{action}' not in allowed list")


async def node_executing(state: AgentState) -> AgentState:
    if not state.get("approved_command"):
        return {**state, "error": "No approved command to execute"}

    command = state["approved_command"]
    max_attempts = 2

    for attempt in range(1, max_attempts + 1):
        if attempt > 1:
            await gw.notify_state(state["incident_id"], "EXECUTING_REMEDIATION",
                                  f"Attempt {attempt}/{max_attempts} — retrying approved command: {command}...")
            await asyncio.sleep(3)

        await gw.notify_state(state["incident_id"], "EXECUTING_REMEDIATION",
                              f"Attempt {attempt}/{max_attempts}: {command}")
        try:
            client = _get_docker_client()
            await asyncio.to_thread(_sync_execute_docker, client, command, state["container_name"])

            logger.info(f"Executed (attempt {attempt}): {command}")
            return state  # success — break retry loop

        except docker.errors.NotFound:
            return {**state, "error": f"Container '{state['container_name']}' not found"}
        except docker.errors.APIError as e:
            if attempt == max_attempts:
                return {**state, "error": f"Docker API error after {max_attempts} attempts: {e}"}
            logger.warning(f"Attempt {attempt} failed: {e} — retrying...")
        except Exception as e:
            if attempt == max_attempts:
                return {**state, "error": str(e)}
            logger.warning(f"Attempt {attempt} failed: {e} — retrying...")

    return {**state, "error": "All execution attempts failed"}


async def node_verifying(state: AgentState) -> AgentState:
    from services.command_policy import parse_docker_command
    parsed = parse_docker_command(state.get("approved_command", ""), default_target=state["container_name"])
    if parsed.verb == "stop":
        await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                              f"Verifying {state['container_name']} stopped as requested...")
        try:
            client = _get_docker_client()
            container = await asyncio.to_thread(client.containers.get, state["container_name"])
            status = getattr(container, "status", None)
            if status in ("exited", "stopped"):
                await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                                      f"Container {state['container_name']} stopped successfully ✓")
                return state
        except Exception as e:
            logger.warning(f"Stop verification: {e}")
        return state

    await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                          f"Checking if {state['container_name']} recovered...")

    try:
        client = _get_docker_client()
        consecutive_running = 0

        for attempt in range(1, 6):
            await asyncio.sleep(3)
            try:
                container = await asyncio.to_thread(client.containers.get, state["container_name"])
                status = getattr(container, "status", None)
                if status == "running":
                    health_status = container.attrs.get("State", {}).get("Health", {}).get("Status")
                    if health_status and health_status not in ("healthy", "none"):
                        await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                                              f"Container running, awaiting health check ({health_status})... ({attempt}/5)")
                        consecutive_running = 0
                    else:
                        consecutive_running += 1
                        if consecutive_running >= 2 or attempt >= 4:
                            await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                                                  f"Container is stable and running ✓ ({attempt}/5)")
                            return state
                else:
                    consecutive_running = 0
            except docker.errors.NotFound:
                consecutive_running = 0

            await gw.notify_state(state["incident_id"], "VERIFYING_HEALTH",
                                  f"Waiting for stability... ({attempt}/5)")

        return {**state, "error": "Container did not reach stable running state after verification window"}

    except Exception as e:
        return {**state, "error": f"Health verification error: {e}"}


async def node_success(state: AgentState) -> AgentState:
    await gw.notify_state(state["incident_id"], "REPORTING_SUCCESS",
                          f"✅ {state['container_name']} is healed and running!")
    await gw.notify_healed(state["incident_id"])
    return state


async def node_error(state: AgentState) -> AgentState:
    reason = state.get("error", "Unknown error in diagnosis pipeline")
    logger.error(f"Incident {state['incident_id']} failed: {reason}")
    await gw.notify_state(state["incident_id"], "ERROR_HANDLING", f"❌ {reason}")
    await gw.notify_failed(state["incident_id"], reason)
    return state


# ─── Routing Functions ────────────────────────────────────────────────────────

def route_after_investigate(state: AgentState) -> str:
    if state.get("error"):
        return "handle_error"
    return "formulating_fix"

def route_after_fix(state: AgentState) -> str:
    if state.get("error"):           return "handle_error"
    if state["risk_level"] == "LOW": return "auto_approve"
    return "human_gate"

def route_after_gate(state: AgentState) -> str:
    if state.get("error") or not state.get("approved_command"):
        return "handle_error"
    return "executing"

def route_after_execute(state: AgentState) -> str:
    return "handle_error" if state.get("error") else "verifying"

def route_after_verify(state: AgentState) -> str:
    return "handle_error" if state.get("error") else "success"


# ─── Build & Compile Graph ────────────────────────────────────────────────────

def build_graph():
    g = StateGraph(AgentState)

    g.add_node("ingesting",          node_ingesting)
    g.add_node("retrieving_context", node_retrieving_context)
    g.add_node("investigating",      node_investigating)
    g.add_node("formulating_fix",    node_formulating_fix)
    g.add_node("auto_approve",       node_auto_approve)
    g.add_node("human_gate",         node_human_gate)
    g.add_node("executing",          node_executing)
    g.add_node("verifying",          node_verifying)
    g.add_node("success",            node_success)
    g.add_node("handle_error",       node_error)

    g.set_entry_point("ingesting")
    g.add_edge("ingesting",          "retrieving_context")
    g.add_edge("retrieving_context", "investigating")

    g.add_conditional_edges("investigating", route_after_investigate, {
        "formulating_fix": "formulating_fix",
        "handle_error":    "handle_error",
    })

    g.add_conditional_edges("formulating_fix", route_after_fix, {
        "auto_approve": "auto_approve",
        "human_gate":   "human_gate",
        "handle_error": "handle_error",
    })
    g.add_edge("auto_approve", "executing")
    g.add_conditional_edges("human_gate", route_after_gate, {
        "executing": "executing",
        "handle_error": "handle_error",
    })
    g.add_conditional_edges("executing", route_after_execute, {
        "verifying": "verifying",
        "handle_error": "handle_error",
    })
    g.add_conditional_edges("verifying", route_after_verify, {
        "success": "success",
        "handle_error": "handle_error",
    })
    g.add_edge("success", END)
    g.add_edge("handle_error",   END)

    return g.compile()


# Compile once at import time
_graph = build_graph()
logger.info("LangGraph compiled ✓")


# ─── Public Entry Point ───────────────────────────────────────────────────────

async def run_diagnosis_graph(payload: dict):
    """Called by the FastAPI background task for each crash event."""
    initial: AgentState = {
        "incident_id":     payload["incidentId"],
        "container_id":    payload["containerId"],
        "container_name":  payload["containerName"],
        "exit_code":       payload["exitCode"],
        "stderr_logs":     payload["stderrLogs"],
        "rag_context":     "",
        "rca_summary":     "",
        "proposed_fix":    "",
        "fix_explanation": "",
        "risk_level":      "UNKNOWN",
        "approved_command": None,
        "error":           None,
        "reasoning_chunks": [],
        "confidence":      50,
    }

    logger.info(f"Starting graph for incident {payload['incidentId']} — {payload['containerName']}")
    try:
        await _graph.ainvoke(initial)
        logger.info(f"Graph completed for incident {payload['incidentId']}")
    except Exception as e:
        logger.error(f"Graph crashed for incident {payload['incidentId']}: {e}")
        await gw.notify_failed(payload["incidentId"], str(e))


# ─── Docker client helper ─────────────────────────────────────────────────────

def _get_docker_client():
    host = DOCKER_HOST
    if host.startswith("tcp://"):
        return docker.DockerClient(base_url=host)
    return docker.DockerClient(base_url="unix:///var/run/docker.sock")
