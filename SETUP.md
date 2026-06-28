# Windows Setup Guide for AutoOps

## ⚠ Critical Step Before Anything Else

AutoOps needs to talk to Docker from inside a container.
On Windows with Docker Desktop you must enable the TCP socket:

1. Open **Docker Desktop**
2. Go to **Settings** (gear icon, top right)
3. Click **General**
4. Enable: ✅ **"Expose daemon on tcp://localhost:2375 without TLS"**
5. Click **Apply & Restart**

Without this step, the gateway and AI service cannot detect container crashes.

---

## First Time Setup

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_TEAM/autoops.git
cd autoops

# 2. Copy env file
copy .env.example .env

# 3. Open .env in VS Code and set:
#    JWT_SECRET=any_long_random_string_here_at_least_32_chars
```

---

## Starting the Project

```bash
# Start all services (run from the autoops/ root)
docker-compose up --build

# ⚠ First run downloads Llama 3.2 (~2 GB) — takes 10–20 minutes
# Watch for this line in logs: "Models ready!"
# After that, every start takes ~30 seconds
```

**Access points after startup:**
| What | URL |
|------|-----|
| Dashboard | http://localhost:5173 |
| Gateway health | http://localhost:3000/api/health |
| AI Service Swagger | http://localhost:8000/docs |

**Login:** `admin@autoops.local` / `autoops123`

---

## Running a Demo Crash

```bash
# Terminal 1 — keep docker-compose running

# Terminal 2 — start the dummy victim app
cd targets/crashy-app
docker-compose up -d --build

# Terminal 3 — trigger crashes
bash scripts/crash_exit1.sh      # Exit code 1 — app error
bash scripts/crash_sigkill.sh    # Exit code 137 — killed
bash scripts/crash_oom.sh        # Out of memory
bash scripts/crash_missing_env.sh  # Missing env var

# Reset to healthy after each crash
bash scripts/reset_app.sh
```

---

## Running Integration Tests

```bash
# Make sure docker-compose is running, then:
node tests/integration.test.js
```

---

## Viewing Logs

```bash
# All services
docker-compose logs -f

# One service
docker-compose logs -f gateway-service
docker-compose logs -f ai-service
docker-compose logs -f ollama

# Check Ollama has the models
curl http://localhost:11434/api/tags
```

---

## Stopping

```bash
docker-compose down        # Stop but keep data
docker-compose down -v     # Stop and delete all data (fresh start)
```

---

## Common Issues

| Problem | Fix |
|---------|-----|
| Gateway can't reach Docker | Enable TCP socket in Docker Desktop → Settings → General |
| Ollama model not loaded | Wait for "Models ready!" in logs, or run: `docker exec autoops-ollama ollama pull llama3.2:3b` |
| ChromaDB connection refused | Run `docker-compose restart chromadb` |
| GPU not detected | Install NVIDIA Container Toolkit: https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html |
| `docker-compose up` fails with port conflict | Another service using port 3000/5173/8000 — stop it first |
