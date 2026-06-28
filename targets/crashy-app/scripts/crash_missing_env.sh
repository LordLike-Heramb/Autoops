#!/bin/bash
# Scenario 4: Missing environment variable crash
echo "🔴 Restarting crashy-demo with missing required env var..."
docker rm -f crashy-demo 2>/dev/null || true
docker run -d \
  --name crashy-demo \
  -e CRASH_MODE=missing_env \
  -p 4000:4000 \
  crashy-app-crashy-app:latest 2>/dev/null || \
docker run -d \
  --name crashy-demo \
  -e CRASH_MODE=missing_env \
  -p 4000:4000 \
  crashy-app_crashy-app:latest
echo "✅ Container will crash immediately — missing REQUIRED_API_KEY."
echo "   Watch the AutoOps dashboard at http://localhost:5173"
