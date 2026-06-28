#!/bin/bash
# Reset — restart crashy-demo in healthy mode
echo "🟢 Resetting crashy-demo to healthy state..."
docker rm -f crashy-demo 2>/dev/null || true
cd "$(dirname "$0")/.." && docker-compose up -d
echo "✅ crashy-demo is healthy and running on http://localhost:4000"
