#!/bin/bash
# Scenario 2: Exit Code 137 — SIGKILL (simulates OOM kill)
echo "🔴 Sending SIGKILL to crashy-demo (exit code 137)..."
docker kill crashy-demo
echo "✅ Container killed. Watch the AutoOps dashboard at http://localhost:5173"
