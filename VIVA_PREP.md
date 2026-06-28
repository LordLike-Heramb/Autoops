# AutoOps — Viva Preparation Guide

## How to Demo (Step by Step)

**Before the viva — do these once:**
```bash
docker-compose up --build     # Start all services
cd targets/crashy-app
docker-compose up -d --build  # Start the victim app
```

**During the viva:**
```bash
bash targets/crashy-app/scripts/demo_runner.sh
```
Pick scenario 1 first (fastest, most reliable). Then show scenario 3 (OOM) for the "wow" moment.
If the evaluator asks about human oversight — run scenario 5 to show the Approve/Override modal.

---

## Likely Questions and Strong Answers

### Q1: What problem does AutoOps solve?
**Answer:** When a Docker container crashes in production, an engineer must be manually paged, must read logs themselves, identify the root cause, and manually run a fix — often at 3 AM. This takes 10–30 minutes per incident. AutoOps reduces this to under 60 seconds by automating the entire diagnosis-to-remediation pipeline, while keeping a human in the loop for any dangerous operation.

### Q2: What is LangGraph and why did you use it?
**Answer:** LangGraph is a library built on top of LangChain that lets you build AI agent pipelines as explicit state machines. We used it because diagnosis is not a single LLM call — it's a sequence of steps: ingest logs → retrieve context → investigate → formulate fix → execute → verify. LangGraph lets us model each step as a node, define transitions between them, and handle errors at every stage. It also makes the agent's reasoning observable and debuggable, which was important for our dashboard's live state display.

### Q3: What is RAG and how does it work in your system?
**Answer:** RAG stands for Retrieval-Augmented Generation. Instead of asking the LLM to diagnose from memory alone, we first search a knowledge base of SRE playbooks and past incidents for similar situations, then inject that context into the LLM prompt. In AutoOps: when a crash occurs, we embed the error text using `nomic-embed-text`, query ChromaDB for the top 3 most similar playbook entries, and include them in the investigation prompt. This makes the LLM's diagnosis much more accurate and grounded in your specific infrastructure's history.

### Q4: What is ChromaDB?
**Answer:** ChromaDB is a vector database — it stores text documents as high-dimensional numerical vectors (embeddings) and allows similarity search: given a query, find the documents most semantically similar to it. We use it to store our SRE knowledge base. When a new crash arrives, we embed the error message and find the playbooks most relevant to that specific error, even if the exact wording is different.

### Q5: What is Ollama and why local LLM instead of ChatGPT?
**Answer:** Ollama is a tool that lets you run open-source LLMs locally on your own machine — no API key, no internet, no cost per call, no data leaving your network. We use Llama 3.2 (3 billion parameters) which runs comfortably on 8 GB RAM with our RTX 3050 GPU. Using a local model is critical for a DevOps tool because: (1) infrastructure logs contain sensitive data that shouldn't go to external APIs, (2) the system must work offline or during network outages, and (3) there's no per-call cost when you're diagnosing hundreds of incidents.

### Q6: How does the Human-in-the-Loop work?
**Answer:** After the AI formulates a fix, it classifies the risk level. LOW risk means `docker restart` — safe to auto-execute, no human needed. HIGH risk means anything that stops containers, runs new images, or modifies configuration — these require explicit SRE approval. When HIGH risk is detected, the LangGraph pipeline pauses and sends the proposed command to the dashboard via Socket.IO. The dashboard shows the Approve/Override modal with a 60-second countdown, the command, and the AI's explanation. The SRE can approve, reject, or edit the command before it runs. The pipeline waits using a thread-safe event — it only proceeds when the SRE acts.

### Q7: How does the real-time dashboard work?
**Answer:** We use Socket.IO for bidirectional real-time communication between the Node.js gateway and the React dashboard. When an event occurs — container crash, agent state change, LLM reasoning token, approval needed, healing complete — the gateway emits a Socket.IO event to all connected clients instantly. The dashboard subscribes to these events using a custom `useSocket` hook. The LLM reasoning text is streamed token-by-token: each token is forwarded from Python FastAPI → gateway → Socket.IO → dashboard, creating the live typing effect you see in the Agent Reasoning panel.

### Q8: What happens if Ollama is slow or the LLM gives a wrong answer?
**Answer:** Several safeguards: (1) The fix command is validated against a whitelist — only `docker restart`, `docker stop`, `docker start` are allowed. Any hallucinated command is rejected. (2) All non-restart commands are automatically escalated to HIGH risk, requiring human approval before execution. (3) If the LLM output cannot be parsed into the expected format, we fall back to a safe `docker restart` with a LOW risk classification. (4) After execution, we verify the container is actually running before marking the incident healed. (5) If verification fails 5 times, the incident is marked failed and the SRE is notified.

### Q9: How is this different from existing tools like Datadog or PagerDuty?
**Answer:** Datadog and PagerDuty detect and alert — they tell you something broke and page an engineer. The engineer still has to diagnose and fix manually. AutoOps goes three steps further: it diagnoses the root cause using an LLM, proposes a specific fix, and executes it. The key innovation is the AI layer between detection and remediation. Also, our system runs entirely locally — no SaaS dependency, no data leaving the network, no subscription cost.

### Q10: What are the limitations of your system?
**Answer:** (1) The local LLM (Llama 3.2 3B) is smaller than GPT-4 — diagnosis accuracy is good for common errors but may struggle with very unusual failures. (2) We can only fix issues at the container level — we can't fix application code bugs, only restart or stop containers. (3) The knowledge base starts small — it gets more useful as more incidents are recorded and added to ChromaDB. (4) Currently monitors Docker only — no Kubernetes support yet (that would be Stage III). We consider these expected limitations for a capstone project and have been transparent about them.

### Q11: Explain the system architecture briefly.
**Answer:** Three-tier architecture in a monorepo: (1) **Client** — React 18 + Vite + Tailwind dashboard with Socket.IO for real-time updates. (2) **Gateway** — Node.js + Express that subscribes to Docker events via the Docker Socket, persists incidents to MongoDB, and acts as the WebSocket hub for the dashboard. (3) **AI Service** — Python FastAPI that hosts the LangGraph state machine, queries ChromaDB for RAG context, calls Ollama for LLM inference, and executes Docker commands via the Python Docker SDK. All five services (+ MongoDB, ChromaDB, Ollama) run in Docker Compose with health checks and ordered startup.

### Q12: Why Python for the AI service and Node.js for the gateway?
**Answer:** LangGraph, ChromaDB, and the Docker Python SDK are Python-native libraries with better support and more mature APIs than their Node.js equivalents. The AI/ML ecosystem is Python-first. Node.js is ideal for the gateway because it handles thousands of WebSocket connections efficiently with its non-blocking event loop, and the Docker event stream is a long-running connection that Node handles well. This polyglot architecture is realistic for production DevOps tooling.

---

## Numbers to Know

| Metric | Value |
|--------|-------|
| Average heal time (Exit 1) | ~25–35 seconds |
| Average heal time (OOM) | ~30–40 seconds |
| LLM model | Llama 3.2 3B |
| Knowledge base size | 13 playbooks + past incidents |
| Crash scenarios covered | 5 |
| Socket.IO events | 7 types |
| REST API endpoints | 11 |
| Services in docker-compose | 6 |
| Lines of code (approx) | ~3,500 |

---

## Demo Script (Memorise This)

1. **"Let me show you the dashboard"** — open http://localhost:5173, log in
2. **"These are the running containers"** — point to the container grid
3. **"Watch what happens when this container crashes"** — run scenario 1
4. **"The system detected the crash immediately"** — point to the red card and toast
5. **"Here the AI is reasoning in real-time"** — point to the reasoning panel streaming
6. **"It identified the root cause"** — point to the RCA appearing
7. **"Low-risk fix — auto-approved and executing"** — point to EXECUTING badge
8. **"Container is back online"** — point to green card and healed banner
9. **"And here's the full incident report"** — go to History page, click the incident
10. **"The entire process took X seconds"** — read from the durationMs in the drawer

---

## If Something Goes Wrong During Demo

| Problem | Quick Fix |
|---------|-----------|
| Container doesn't crash | Run `docker kill crashy-demo` directly |
| AI reasoning doesn't appear | Refresh dashboard, check Socket.IO connection indicator |
| Ollama slow | Tell evaluator: "The LLM is running locally on our GPU — first inference is slower" |
| Healing fails | Show the History page and explain what would happen in the failure path |
| Dashboard blank | Check `docker-compose logs gateway-service` for errors |
| Port already in use on startup | Run `docker-compose down` then `docker-compose up` |

**Always have the backup video ready:** Record a clean 3-minute demo before the viva day.
