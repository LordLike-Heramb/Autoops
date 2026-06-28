#!/bin/bash
# Scenario 3: OOM kill — restart container with memory bomb mode
echo "🔴 Restarting crashy-demo in OOM mode (memory limit: 64MB)..."
docker rm -f crashy-demo 2>/dev/null || true
docker run -d \
  --name crashy-demo \
  --memory="64m" \
  --memory-swap="64m" \
  -e CRASH_MODE=oom \
  -p 4000:4000 \
  crashy-app-crashy-app:latest 2>/dev/null || \
docker run -d \
  --name crashy-demo \
  --memory="64m" \
  --memory-swap="64m" \
  -e CRASH_MODE=oom \
  -p 4000:4000 \
  crashy-app_crashy-app:latest
echo "✅ OOM scenario started. Container will be killed by kernel shortly."
echo "   Watch the AutoOps dashboard at http://localhost:5173"
