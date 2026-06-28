# AutoOps — Final Submission Package

## Submission Contents

| File | Description |
|------|-------------|
| `AutoOps_Stage2_Report.docx`     | Full Stage II academic report (9 sections, 40+ pages) |
| `AutoOps_LogBook_StageII.docx`   | Complete log book with 12 weekly entries + sign-off pages |
| `autoops-phase3-final.zip`       | Complete source code (75 files, all 4 phases) |

---

## Document Summary

### Stage II Report (`AutoOps_Stage2_Report.docx`)
1. Abstract
2. Introduction — background, motivation, problem statement, objectives
3. Literature Review — AIOps research, RAG, LangGraph, comparison table
4. System Design — architecture, LangGraph state machine, human-in-the-loop, RAG
5. Implementation — tech stack, challenges, file structure
6. Results and Testing — 5 crash scenarios, timing breakdown, integration test output
7. Dashboard Features — all 5 pages described
8. Conclusion — summary, limitations, future work
9. References — 10 citations
10. Appendix A — full API reference (REST + Socket.IO)

### Log Book (`AutoOps_LogBook_StageII.docx`)
- Cover page matching Stage I format
- Complete 12-week index table
- Individual weekly entries with activities performed
- Signature blocks for Guide / Coordinator / HOD
- Project completion certificate with all 4 team member signatures

---

## Source Code Quick Start

```bash
# Unzip source code
unzip autoops-phase3-final.zip
cd autoops

# Prerequisites: Docker Desktop (Windows — enable TCP socket)
# Docker Desktop → Settings → General → Expose daemon on tcp://localhost:2375

# Configure
cp .env.example .env
# Edit .env: set JWT_SECRET to any 32+ char random string

# Start everything (first run ~15 min for model download)
docker-compose up --build

# Access
# Dashboard:   http://localhost:5173
# Login:       admin@autoops.local / autoops123

# Run demo crash
cd targets/crashy-app
docker-compose up -d --build
bash scripts/demo_runner.sh
```

---

## Viva Demo Order (Recommended)

1. Open dashboard → show login → log in
2. Show container grid (Monitor page)
3. Run **Scenario 1** (Exit Code 1 crash) — fastest, cleanest demo
4. Point out: red alert → reasoning panel → AI thinking stream → auto-healed → green banner
5. Navigate to **History page** → click the incident → show full RCA in drawer
6. (If time) Run **Scenario 3** (OOM) to show a different failure mode
7. (If asked about human oversight) Run **Scenario 5** to show Approve/Override modal

---

## Team Contributions

| Member | Roll No | Primary Work |
|--------|---------|--------------|
| Shinde Harshit Satish   | 231101023 | AI Service — LangGraph graph, Ollama prompts, RAG pipeline |
| Deore Pushkar Nagraj    | 231101003 | Gateway Service — Docker watcher, REST API, MongoDB, Socket.IO |
| Chaudhari Heramb Vinayak| 231101036 | React Dashboard — all 5 pages, real-time events, UI components |
| Patil Mahesh Rajendra   | 231101039 | DevOps — Docker Compose, Ollama setup, crash scripts, testing, docs |

**Guide:** Dr. S. S. Sonawane  
**Institute:** R. C. Patel Institute of Technology, Shirpur — 425405  
**Academic Year:** 2025-26
