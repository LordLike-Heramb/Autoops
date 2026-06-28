# AutoOps — Self-Healing DevOps Infrastructure

AI-powered autonomous operations platform that detects container crashes, diagnoses root causes using a local LLM, and automatically remediates — all streamed live to a real-time dashboard.

## Prerequisites

Install these once on every team member's machine:

| Tool | Link | Notes |
|------|------|-------|
| Docker Desktop | https://docker.com/products/docker-desktop | Enable WSL2 backend on Windows |
| Node.js 20 LTS | https://nodejs.org | For local dev outside Docker |
| Python 3.11 | https://python.org | For local dev outside Docker |
| VS Code | https://code.visualstudio.com | Recommended editor |

### Windows — Critical Step
After installing Docker Desktop, go to:
**Settings → General → Enable "Expose daemon on tcp://localhost:2375 without TLS"**

This is required for the gateway service to connect to Docker from inside a container.

---

## Quick Start (First Time)

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_TEAM/autoops.git
cd autoops

# 2. Set up environment
cp .env.example .env
# Open .env and set JWT_SECRET to any long random string

# 3. Start everything
docker-compose up --build

# First run downloads Ollama + Llama 3.2 (~2 GB) — takes 10-15 min
# Subsequent runs take ~30 seconds
```

### Access Points
| Service | URL |
|---------|-----|
| Dashboard | http://localhost:5173 |
| Gateway API | http://localhost:3000/api/health |
| AI Service (Swagger) | http://localhost:8000/docs |
| ChromaDB | http://localhost:8001 |
| Ollama | http://localhost:11434/api/tags |

**Default login:** `admin@autoops.local` / `autoops123`

---

## Run a Demo Crash

```bash
# Start the dummy target app
cd targets/crashy-app
docker-compose up -d --build

# Trigger a crash (in a new terminal)
bash scripts/crash_exit1.sh     # Exit Code 1 — app crash
bash scripts/crash_sigkill.sh   # Exit Code 137 — SIGKILL
bash scripts/crash_oom.sh       # Out of Memory kill
bash scripts/crash_missing_env.sh  # Missing env var

# Watch http://localhost:5173 for the full healing flow

# Reset to healthy
bash scripts/reset_app.sh
```

---

## Project Structure

```
autoops/
├── client/                  React 18 + Vite + Tailwind dashboard
├── gateway-service/         Node.js + Express + Socket.IO gateway
├── ai-service/              Python FastAPI + LangGraph AI engine
├── targets/crashy-app/      Dummy target app + crash scripts
├── docker-compose.yml       Start all services
├── .env.example             Environment variable template
└── README.md                This file
```

---

## Architecture

```
[Docker Events] → gateway-service → ai-service (LangGraph)
                         ↕                    ↕
                   [Socket.IO]           [Ollama LLM]
                         ↕                    ↕
                   React Dashboard      [ChromaDB RAG]
```

**Full healing flow:**
1. Container crashes → Docker emits event
2. Gateway catches event, fetches logs, creates Incident in MongoDB
3. AI service starts LangGraph pipeline:
   - INGESTING → RETRIEVING_CONTEXT (ChromaDB RAG)
   - INVESTIGATING (Llama 3.2 root cause analysis)
   - FORMULATING_FIX (safe shell command generation)
   - LOW risk → auto-execute | HIGH risk → ask SRE
   - EXECUTING → VERIFYING_HEALTH → REPORTING_SUCCESS
4. Dashboard streams all of this live via Socket.IO

---

## Team Responsibilities

| Member | Owns |
|--------|------|
| Shinde Harshit | AI Service — LangGraph, prompts, RAG |
| Deore Pushkar | Gateway Service — Docker watcher, REST API, MongoDB |
| Chaudhari Heramb | React Dashboard — all pages, Socket.IO client |
| Patil Mahesh | DevOps — Docker Compose, Ollama setup, crash scripts, docs |

---

## Development Tips

```bash
# View logs for one service
docker-compose logs -f gateway-service
docker-compose logs -f ai-service

# Restart one service after code change
docker-compose restart gateway-service

# Seed ChromaDB knowledge base manually
curl -X POST http://localhost:8000/api/ai/knowledge/seed

# Check all service health
curl http://localhost:3000/api/health
curl http://localhost:8000/api/health
```
