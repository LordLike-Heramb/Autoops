# AutoOps RAG Model (Retrieval-Augmented Generation)

## Overview
The **AutoOps RAG Model** provides context-aware knowledge retrieval for autonomous infrastructure remediation. When any monitored container (including the dummy system `crashy-demo`) crashes, AutoOps automatically triggers this RAG model before any LLM root cause analysis (RCA) or fix formulation occurs.

```
                    ┌─────────────────────────┐
                    │  Dummy App / Container  │
                    │         CRASH           │
                    └────────────┬────────────┘
                                 │ Docker 'die' event
                                 ▼
                    ┌─────────────────────────┐
                    │     Gateway Service     │
                    │   (Docker Event Stream) │
                    └────────────┬────────────┘
                                 │ POST /api/ai/analyze
                                 ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        AI SERVICE: LANGGRAPH                           │
│                                                                        │
│   [1. INGESTING]                                                      │
│          │                                                             │
│          ▼                                                             │
│   [2. RETRIEVING_CONTEXT (RAG MODEL TRIGGERED)] ◀─── RAG MODEL         │
│          │                                          • Error query      │
│          │  Checks incident data & retrieves        • Cosine similarity│
│          │  top 3 matching playbooks/incidents       • ChromaDB HNSW   │
│          ▼                                                             │
│   [3. INVESTIGATING]                                                  │
│          │  LLM receives crash logs + RAG context                      │
│          ▼                                                             │
│   [4. FORMULATING_FIX]                                                │
│          │  Proposes safe command & risk rating                        │
│          ▼                                                             │
│   [5. EXECUTING ➔ 6. VERIFYING]                                       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## How It Works

### 1. Automatic Trigger on Container Crash
1. The **Gateway Service** listens to the Docker daemon event socket 24/7.
2. When the dummy service (`crashy-demo`) or any victim container halts (`die` event):
   - The Gateway captures the exit code and the last 100 lines of `stderr` logs.
   - It forwards the payload to `ai-service` at `/api/ai/analyze`.
3. The LangGraph state machine enters the `RETRIEVING_CONTEXT` state, triggering `rag_model.check_incident_data(...)`.

### 2. Incident Data Check & Semantic Retrieval
The RAG model performs a structured data verification check against the vector knowledge base:
- **Query Construction**: Assembles container metadata, exit code, and failure stack trace.
- **Dense Vector Search**: Queries ChromaDB (embedded with `nomic-embed-text` / cosine similarity metric).
- **Playbook Verification**: Retrieves the top 3 most relevant SRE playbooks and historical incident postmortems.
- **Match Scoring**: Calculates semantic similarity percentage (e.g., `[PLAYBOOK — 94.2% match]`).
- **Prompt Grounding**: Injects verified runbooks into the LLM diagnosis prompt so the LLM does not hallucinate commands.

---

## Knowledge Base Playbooks

The RAG model contains pre-seeded playbooks covering common container failure modes:

| Playbook ID | Failure Mode | Exit Code / Signature | Root Cause & Remediation |
|-------------|--------------|-----------------------|--------------------------|
| `pb-001` | Application Crash | Exit 1 / Uncaught Exception | Unhandled runtime error → Auto `docker restart` |
| `pb-002` | Out of Memory (OOM) | Exit 137 / SIGKILL | Memory limit exceeded → Restart & increase limits |
| `pb-003` | Graceful Stop | Exit 0 | Expected shutdown → Verify service role |
| `pb-004` | Shell / Config Misuse | Exit 2 | Invalid command or missing files → SRE alert |
| `pb-005` | Port Conflict | EADDRINUSE | Port binding conflict → Human approval gate |
| `pb-006` | Missing Environment | TypeError / KeyError | Missing config → Human approval gate |
| `pb-007` | Database Connection | ECONNREFUSED | Database unreachable → Check Mongo & restart |
| `pb-008` | Node.js Heap OOM | Allocation failed | JavaScript heap exhausted → Restart with heap opt |
| `pb-009` | Python Module Missing | ModuleNotFoundError | Missing dependency → Docker image rebuild |
| `pb-010` | Health Check Timeout | Unhealthy | Container unresponsive → Docker restart |
| `pb-011` | Graceful SIGTERM | Exit 143 | Termination signal received → Docker start |
| `pb-012` | Disk Space Exhausted | ENOSPC | Host/volume full → SRE notification |
| `inc-001..003`| Historical Incidents | Various | Past incident postmortems & resolution history |

---

## Code Structure

- `ai-service/rag/`
  - `__init__.py`: Package entrypoint exporting `RAGModel`, `rag_model`, and retrieval APIs.
  - `model.py`: Core `RAGModel` class executing `check_incident_data()` and similarity matching.
  - `knowledge_base.py`: ChromaDB connection, collection lifecycle, and document indexing.
  - `retriever.py`: Vector search, similarity calculation, and context formatting.
  - `playbooks.py`: SRE playbooks and historical incident dataset.
- `rag/`
  - `verify_rag.py`: Standalone verification script to test RAG data checks across all failure scenarios.

---

## Standalone Verification

To test the RAG model and incident data check without starting the entire Docker stack:
```bash
python rag/verify_rag.py
```
This tests matching against Exit 1 crashes, Exit 137 OOM kills, Port conflicts, and Missing environment variables.
