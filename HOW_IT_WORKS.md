# AutoOps — How It Works (Plain English)

## The Problem We're Solving

When a server app crashes at 3 AM, someone has to:
1. Get woken up by an alert
2. Read the error logs
3. Figure out why it crashed
4. Decide how to fix it
5. Run the fix manually

This takes 15–30 minutes. AutoOps does all of this in under 60 seconds, automatically.

---

## What Each Part Does (The 6 Services)

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Your Web Browser                             │
│                   Dashboard: localhost:5173                          │
│   Shows containers, progress bar, AI thinking, healed banner        │
└──────────────────────────┬──────────────────────────────────────────┘
                           │  WebSocket (live updates)
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Gateway Service (Node.js)                         │
│                        localhost:3000                                │
│  • Watches Docker for crashes                                        │
│  • Saves incidents to MongoDB                                        │
│  • Sends updates to the dashboard in real-time                       │
└──────────────────────────┬──────────────────────────────────────────┘
                           │  HTTP call
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     AI Service (Python)                              │
│                        localhost:8000                                │
│  • Runs the diagnosis pipeline (LangGraph)                           │
│  • Talks to the AI model (Ollama)                                    │
│  • Searches the knowledge base (ChromaDB)                            │
│  • Runs the fix (Docker SDK)                                         │
└───────┬───────────────────────┬────────────────────────────────────┘
        │                       │
        ▼                       ▼
┌──────────────┐      ┌─────────────────────┐
│    Ollama    │      │      ChromaDB        │
│  (Local AI   │      │  (Knowledge Base)    │
│   Model)     │      │  13 SRE playbooks    │
│  Llama 3.2   │      │  Past incidents      │
└──────────────┘      └─────────────────────┘
```

---

## The Step-by-Step Flow When a Crash Happens

### Step 1 — Crash Happens
The demo app (crashy-demo) gets a `/crash` request and throws an unhandled error:
```
TypeError: Cannot read properties of undefined (reading 'id')
```
The app process exits with code 1.

### Step 2 — Docker Detects It
Docker sees the container stopped. It fires a `die` event on the Docker socket.

### Step 3 — Gateway Catches It
The Gateway (Node.js) is listening to Docker events 24/7.
It sees the `die` event, fetches the last 100 lines of error logs,
and saves a new Incident record to MongoDB.

### Step 4 — Dashboard Gets Alerted Instantly
Via WebSocket (Socket.IO), the dashboard receives `incident:new`.
- The container card turns **RED** with a pulsing border
- A progress bar appears at the top of the page
- Browser tab changes to 🔴 ALERT

### Step 5 — AI Pipeline Starts (6 steps)

**Step 5a — INGESTING**
Gateway sends the crash logs to the AI Service via HTTP POST.
AI Service receives the logs and initializes the diagnosis.

**Step 5b — RETRIEVING CONTEXT (RAG)**
The error text is converted to a vector (a list of numbers).
ChromaDB searches 13 pre-loaded playbooks for the most similar past incidents.
It finds: "Exit Code 1 — Application Error / Unhandled Exception"

**Step 5c — INVESTIGATING**
The local AI model (Llama 3.2, running on your RTX 3050 GPU) receives:
- The actual error logs
- The relevant playbooks from ChromaDB
- A prompt asking: "Why did this container crash?"

It responds:
> "The container crashed due to an unhandled TypeError in the application code.
> The error occurred when the code tried to read property 'id' from an undefined object,
> indicating an unexpected null response from an upstream service."

### Step 5d — FORMULATING THE FIX
AI is asked: "What is the safest command to fix this?"

It responds:
```
COMMAND: docker restart crashy-demo
EXPLANATION: Restarting the container to recover from the unhandled runtime exception.
RISK: LOW
```

Because RISK is LOW → the fix is **auto-approved** (no human needed).

**Step 5e — EXECUTING**
The AI Service runs `docker restart crashy-demo` using the Python Docker SDK.
The container restarts.

**Step 5f — VERIFYING HEALTH**
Every 4 seconds, the AI checks if the container is running.
Once it confirms `status: running` → success.

### Step 6 — Dashboard Shows Healed
- Progress bar hits 100%
- "✅ Container is back online" message appears
- Container card turns **GREEN**
- "🎉 Healed!" banner slides in from the top
- Incident saved to MongoDB with full details

---

## The 3 Files You Use for the Demo

In the `autoops/` folder:

| File | What it does |
|------|--------------|
| `START_AUTOOPS.bat` | Starts everything — double click once |
| `TRIGGER_CRASH.bat` | Crashes the demo app — double click during demo |
| `RESET_DEMO.bat` | Restarts the demo app healthy — use between demos |

---

## What the Evaluator Sees (What to Say)

**You say:** "Let me show you a container crashing and being healed automatically."

1. Double-click `TRIGGER_CRASH.bat`
2. Point to the dashboard: "The red card means the app crashed."
3. Point to the progress bar: "This is AutoOps working — step by step."
4. Point to INVESTIGATING step: "The local AI is reading the logs right now."
5. Point to the AI explanation box: "It says why the app crashed, in plain English."
6. Point to EXECUTING step: "It decided to restart the container — a safe fix."
7. Container turns green: "Done. Healed in under 60 seconds. No human needed."
8. Navigate to History page: "Every incident is logged here with the full diagnosis."

---

## Common Questions from Evaluators

**Q: What if the AI decides a dangerous fix?**
A: Any command other than `docker restart` is flagged as HIGH risk.
The system pauses and shows an Approve/Override screen with a 60-second timer.
The engineer can approve, edit, or reject the command before anything runs.

**Q: Why local AI instead of ChatGPT?**
A: Infrastructure logs contain sensitive data. We use Llama 3.2 running locally on the RTX 3050 GPU — no data leaves the machine, no cost per call, works offline.

**Q: What is RAG?**
A: Instead of asking the AI from memory alone, we first search a database of 13 SRE playbooks for similar crashes. The relevant playbook is included in the AI's prompt, making its diagnosis more accurate.

**Q: What is LangGraph?**
A: It's the framework that runs the 6-step diagnosis pipeline. Each step is a node in a graph. If any step fails, the system goes to error handling and notifies the engineer.
