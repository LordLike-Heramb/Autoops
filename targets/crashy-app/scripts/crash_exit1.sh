#!/bin/bash
# Scenario 1: Exit Code 1 — Application crash (uncaught exception)
echo "🔴 Triggering Exit Code 1 crash on crashy-demo..."
curl -s http://localhost:4000/crash > /dev/null
echo "✅ Crash triggered. Watch the AutoOps dashboard at http://localhost:5173"
