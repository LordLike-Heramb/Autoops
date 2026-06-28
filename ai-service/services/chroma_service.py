import chromadb
import os
import logging
from chromadb.utils import embedding_functions

logger = logging.getLogger(__name__)

_client: chromadb.AsyncHttpClient = None
_collection = None

COLLECTION_NAME = "knowledge_base"


async def init_chroma():
    """Initialize ChromaDB client and collection."""
    global _client, _collection

    host = os.getenv("CHROMA_HOST", "chromadb")
    port = int(os.getenv("CHROMA_PORT", "8000"))

    try:
        _client = await chromadb.AsyncHttpClient(host=host, port=port)
        _collection = await _client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
        count = await _collection.count()
        logger.info(f"✅  ChromaDB ready — collection '{COLLECTION_NAME}' has {count} documents")

        if count == 0:
            logger.info("📚  Knowledge base empty — seeding now...")
            await seed_knowledge_base()
    except Exception as e:
        logger.error(f"❌  ChromaDB init failed: {e}")


async def retrieve_context(error_text: str, n_results: int = 3) -> str:
    """
    Embed the error text and retrieve the top n similar knowledge base entries.
    Returns a formatted string ready to inject into the LLM prompt.
    """
    if _collection is None:
        return "[Knowledge base unavailable]"

    try:
        results = await _collection.query(
            query_texts=[error_text],
            n_results=min(n_results, await _collection.count()),
            include=["documents", "metadatas", "distances"],
        )

        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
        distances = results.get("distances", [[]])[0]

        if not docs:
            return "[No relevant context found in knowledge base]"

        context_parts = []
        for doc, meta, dist in zip(docs, metas, distances):
            similarity = round((1 - dist) * 100, 1)
            context_parts.append(
                f"[{meta.get('type', 'playbook').upper()} — {similarity}% match]\n{doc}"
            )

        return "\n\n---\n\n".join(context_parts)
    except Exception as e:
        logger.error(f"ChromaDB query error: {e}")
        return "[Context retrieval failed]"


async def store_document(doc_id: str, text: str, metadata: dict):
    """Store a document in the knowledge base."""
    if _collection is None:
        return
    await _collection.upsert(
        ids=[doc_id],
        documents=[text],
        metadatas=[metadata],
    )


async def seed_knowledge_base():
    """Seed ChromaDB with SRE playbooks and synthetic past incidents."""
    playbooks = [
        {
            "id": "pb-001",
            "type": "playbook",
            "tags": "exit-1,app-crash,unhandled-exception",
            "text": """Exit Code 1 — Application Error / Unhandled Exception
Symptoms: Container exits with code 1. stderr shows 'Error:' or 'Uncaught Exception' or Python traceback.
Root Cause: The application encountered a fatal runtime error it could not recover from.
Fix: docker restart <container_name>
Notes: Safe to auto-restart. Check logs for the root exception. If it keeps crashing, the issue is in the application code.""",
        },
        {
            "id": "pb-002",
            "type": "playbook",
            "tags": "exit-137,oom,sigkill,memory",
            "text": """Exit Code 137 — Out of Memory (OOM Kill) or SIGKILL
Symptoms: Container exits with code 137. Docker may log 'OOMKilled: true'.
Root Cause: Container exceeded its memory limit and was killed by the kernel OOM killer, or was manually killed with docker kill.
Fix: docker restart <container_name>
Advanced Fix: docker update --memory 512m <container_name> && docker restart <container_name>
Notes: If OOMKilled, consider increasing memory limits in docker-compose. Monitor memory after restart.""",
        },
        {
            "id": "pb-003",
            "type": "playbook",
            "tags": "exit-0,graceful-stop",
            "text": """Exit Code 0 — Graceful Stop
Symptoms: Container exits with code 0. No error in stderr.
Root Cause: Application finished its work or was gracefully stopped (docker stop).
Fix: docker start <container_name>
Notes: This is usually not a crash. Check if the container is supposed to be a long-running service.""",
        },
        {
            "id": "pb-004",
            "type": "playbook",
            "tags": "exit-2,misuse,config-error",
            "text": """Exit Code 2 — Misuse of Shell Command or Configuration Error
Symptoms: Container exits immediately with code 2. stderr shows 'No such file or directory', 'permission denied', or invalid option.
Root Cause: The startup command is wrong, a required file is missing, or environment variable not set.
Fix: Inspect docker logs <container_name> for the specific error. Fix the configuration.
Notes: Cannot auto-fix configuration errors. Notify SRE for manual intervention.""",
        },
        {
            "id": "pb-005",
            "type": "playbook",
            "tags": "port-conflict,address-in-use,eaddrinuse",
            "text": """Port Already in Use — EADDRINUSE
Symptoms: Container fails to start with error: 'EADDRINUSE' or 'address already in use' or 'bind: address already in use'.
Root Cause: Another container or process is already using the required port.
Fix: Identify the conflicting container with docker ps and stop it: docker stop <conflicting_container>
Notes: Requires human approval before stopping any other container.""",
        },
        {
            "id": "pb-006",
            "type": "playbook",
            "tags": "env-var,missing-environment,cannot-read-properties",
            "text": """Missing Environment Variable
Symptoms: App crashes immediately. stderr shows 'Cannot read properties of undefined', 'env variable not set', or 'KeyError' in Python.
Root Cause: A required environment variable is missing from the container configuration.
Fix: Cannot auto-fix. Notify SRE: add the missing environment variable to docker-compose.yml and redeploy.
Notes: Do NOT restart the container — it will crash again immediately with the same error.""",
        },
        {
            "id": "pb-007",
            "type": "playbook",
            "tags": "database,mongodb,connection-refused,ECONNREFUSED",
            "text": """Database Connection Refused
Symptoms: App crashes with 'ECONNREFUSED' or 'Connection refused' or 'MongoNetworkError'.
Root Cause: The database container is not running or not ready yet, or the connection string is wrong.
Fix: Check if the DB container is healthy: docker ps | grep mongo. If down, restart DB: docker restart autoops-mongo
Notes: App container may need a restart after DB comes back up.""",
        },
        {
            "id": "pb-008",
            "type": "playbook",
            "tags": "heap,javascript,FATAL ERROR,allocation failed",
            "text": """Node.js Heap Out of Memory
Symptoms: stderr shows 'FATAL ERROR: CALL_AND_RETRY_LAST Allocation failed - JavaScript heap out of memory'.
Root Cause: Node.js process ran out of heap memory. Default heap is ~1.5 GB.
Fix: docker restart <container_name>
Advanced: Set NODE_OPTIONS=--max-old-space-size=2048 in environment and restart.
Notes: Memory leak likely. Check for unreleased event listeners or large object accumulation.""",
        },
        {
            "id": "pb-009",
            "type": "playbook",
            "tags": "python,importerror,modulenotfounderror",
            "text": """Python Module Not Found
Symptoms: Container exits with 'ModuleNotFoundError' or 'ImportError' in stderr.
Root Cause: A Python package was not installed in the container image.
Fix: The Docker image needs to be rebuilt with the missing dependency. Cannot auto-fix at runtime.
Notes: Notify SRE. Check requirements.txt and rebuild: docker-compose build <service>""",
        },
        {
            "id": "pb-010",
            "type": "playbook",
            "tags": "timeout,health-check,unhealthy",
            "text": """Container Health Check Timeout
Symptoms: Docker reports container as 'unhealthy'. Health check endpoint returns 5xx or times out.
Root Cause: Application started but is not responding to health checks. May be overloaded or deadlocked.
Fix: docker restart <container_name>
Notes: Check if the /health endpoint is implemented. Consider increasing healthcheck interval in docker-compose.""",
        },
        {
            "id": "pb-011",
            "type": "playbook",
            "tags": "sigterm,graceful,shutdown",
            "text": """Exit Code 143 — SIGTERM (Graceful Shutdown)
Symptoms: Container exits with code 143.
Root Cause: Container received SIGTERM signal — usually from docker stop or orchestrator.
Fix: docker start <container_name>
Notes: Normal shutdown signal. Not a crash unless unexpected. Check if triggered by resource constraints.""",
        },
        {
            "id": "pb-012",
            "type": "playbook",
            "tags": "disk,no space left,storage",
            "text": """No Space Left on Device
Symptoms: stderr shows 'ENOSPC' or 'No space left on device'.
Root Cause: Docker host disk is full, or the container volume has reached its limit.
Fix: Notify SRE immediately — cannot auto-fix disk space issues.
Notes: Run docker system prune on the host to free unused layers and volumes.""",
        },
        {
            "id": "inc-001",
            "type": "past_incident",
            "tags": "exit-137,oom,nodejs",
            "text": """Past Incident: Node.js API crashed with exit code 137
Date: 2025-03-15 | Service: api-gateway | Duration: 47 seconds to heal
Error: OOMKilled — container exceeded 256MB memory limit
RCA: Memory leak in WebSocket connection handler — connections not cleaned up on client disconnect
Fix Applied: docker restart api-gateway
Follow-up: Increased memory limit to 512MB, fixed connection cleanup bug""",
        },
        {
            "id": "inc-002",
            "type": "past_incident",
            "tags": "exit-1,database,ECONNREFUSED",
            "text": """Past Incident: Backend service crashed on startup
Date: 2025-04-02 | Service: backend-api | Duration: 23 seconds to heal
Error: Error: connect ECONNREFUSED 127.0.0.1:27017
RCA: MongoDB container restarted due to host maintenance, backend didn't retry connection
Fix Applied: docker restart backend-api
Follow-up: Added retry logic with exponential backoff for DB connections""",
        },
        {
            "id": "inc-003",
            "type": "past_incident",
            "tags": "exit-1,env-var,missing",
            "text": """Past Incident: Payment service crashed immediately on deploy
Date: 2025-04-10 | Service: payment-service | Duration: manual fix — 8 minutes
Error: TypeError: Cannot read properties of undefined (reading 'STRIPE_KEY')
RCA: New environment variable STRIPE_KEY added to code but not added to docker-compose.yml
Fix Applied: Manual — added env var and redeployed
Follow-up: Added startup validation that checks all required env vars before service starts""",
        },
    ]

    for p in playbooks:
        await store_document(
            doc_id=p["id"],
            text=p["text"],
            metadata={"type": p["type"], "tags": p["tags"]},
        )

    logger.info(f"✅  Seeded {len(playbooks)} documents into ChromaDB knowledge base")
