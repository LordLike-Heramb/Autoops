#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# AutoOps Demo Runner
# Interactive script for running crash scenarios during the viva demo.
# Usage: bash scripts/demo_runner.sh
# ─────────────────────────────────────────────────────────────────────────────

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

GATEWAY_URL="${GATEWAY_URL:-http://localhost:3000}"
DASHBOARD_URL="${DASHBOARD_URL:-http://localhost:5173}"

print_header() {
  echo ""
  echo -e "${BOLD}${BLUE}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}${BLUE}║       AutoOps Demo Runner  v1.0          ║${NC}"
  echo -e "${BOLD}${BLUE}╚══════════════════════════════════════════╝${NC}"
  echo ""
}

check_services() {
  echo -e "${CYAN}Checking services...${NC}"
  if curl -sf "${GATEWAY_URL}/api/health" > /dev/null 2>&1; then
    echo -e "  ${GREEN}✓${NC} Gateway running"
  else
    echo -e "  ${RED}✗${NC} Gateway not responding — run: docker-compose up"
    exit 1
  fi
  if curl -sf "http://localhost:8000/api/health" > /dev/null 2>&1; then
    echo -e "  ${GREEN}✓${NC} AI Service running"
  else
    echo -e "  ${RED}✗${NC} AI Service not responding"
    exit 1
  fi
  echo ""
}

build_target() {
  echo -e "${CYAN}Building crashy-app image...${NC}"
  cd "$(dirname "$0")/.." && docker-compose build --quiet 2>&1 | tail -2
  echo -e "  ${GREEN}✓${NC} Image ready"
  echo ""
}

start_healthy() {
  echo -e "${CYAN}Starting crashy-demo in healthy state...${NC}"
  docker rm -f crashy-demo 2>/dev/null || true
  cd "$(dirname "$0")/.." && docker-compose up -d
  sleep 2
  if docker ps | grep -q crashy-demo; then
    echo -e "  ${GREEN}✓${NC} crashy-demo running on http://localhost:4000"
  else
    echo -e "  ${RED}✗${NC} Failed to start crashy-demo"
  fi
  echo ""
}

wait_for_key() {
  echo -e "${YELLOW}  Press ENTER to trigger the crash...${NC}"
  read -r
}

scenario_exit1() {
  echo -e "${BOLD}${RED}▶ Scenario 1: Exit Code 1 — Application Crash${NC}"
  echo -e "  This simulates an unhandled TypeError in the Node.js app."
  echo -e "  AutoOps will: detect → diagnose → auto-restart (LOW risk)"
  echo ""
  wait_for_key
  echo -e "${RED}  💥 Triggering crash...${NC}"
  curl -sf http://localhost:4000/crash > /dev/null || true
  docker kill --signal=SIGTERM crashy-demo 2>/dev/null || docker kill crashy-demo 2>/dev/null || true
  echo -e "  ${YELLOW}→ Watch dashboard: ${DASHBOARD_URL}${NC}"
}

scenario_sigkill() {
  echo -e "${BOLD}${RED}▶ Scenario 2: Exit Code 137 — SIGKILL${NC}"
  echo -e "  This simulates a forceful kill (like OOM or docker kill)."
  echo -e "  AutoOps will: detect → diagnose → auto-restart (LOW risk)"
  echo ""
  wait_for_key
  echo -e "${RED}  💥 Sending SIGKILL...${NC}"
  docker kill crashy-demo 2>/dev/null || true
  echo -e "  ${YELLOW}→ Watch dashboard: ${DASHBOARD_URL}${NC}"
}

scenario_oom() {
  echo -e "${BOLD}${RED}▶ Scenario 3: OOM Kill (Memory Limit Exceeded)${NC}"
  echo -e "  Container starts with 64 MB limit — memory bomb fills it up."
  echo -e "  AutoOps will: detect OOMKilled → diagnose → auto-restart (LOW risk)"
  echo ""
  wait_for_key
  echo -e "${RED}  💥 Starting OOM scenario (64 MB limit)...${NC}"
  docker rm -f crashy-demo 2>/dev/null || true
  IMAGE=$(docker images --format "{{.Repository}}:{{.Tag}}" | grep crashy | head -1)
  docker run -d \
    --name crashy-demo \
    --memory="64m" \
    --memory-swap="64m" \
    -e CRASH_MODE=oom \
    -p 4000:4000 \
    "$IMAGE" 2>/dev/null
  echo -e "  ${YELLOW}Container will be OOM-killed in ~10 seconds${NC}"
  echo -e "  ${YELLOW}→ Watch dashboard: ${DASHBOARD_URL}${NC}"
}

scenario_missing_env() {
  echo -e "${BOLD}${RED}▶ Scenario 4: Missing Environment Variable${NC}"
  echo -e "  App starts without REQUIRED_API_KEY — crashes immediately."
  echo -e "  AutoOps will: detect → diagnose → notify SRE (cannot auto-fix)"
  echo ""
  wait_for_key
  echo -e "${RED}  💥 Starting with missing env var...${NC}"
  docker rm -f crashy-demo 2>/dev/null || true
  IMAGE=$(docker images --format "{{.Repository}}:{{.Tag}}" | grep crashy | head -1)
  docker run -d \
    --name crashy-demo \
    -e CRASH_MODE=missing_env \
    -p 4000:4000 \
    "$IMAGE" 2>/dev/null
  echo -e "  ${YELLOW}Container will crash immediately${NC}"
  echo -e "  ${YELLOW}→ Watch dashboard: ${DASHBOARD_URL}${NC}"
}

scenario_manual_kill() {
  echo -e "${BOLD}${RED}▶ Scenario 5: Repeated Crash (High-Risk Fix Demo)${NC}"
  echo -e "  Kill the container twice to demonstrate the full approve flow."
  echo -e "  AutoOps will: detect → diagnose → request HUMAN APPROVAL → execute"
  echo ""
  echo -e "${YELLOW}  Note: For this scenario we manually edit the risk in the AI response"
  echo -e "  to demonstrate the Approve/Override screen. Kill the container when ready.${NC}"
  echo ""
  wait_for_key
  echo -e "${RED}  💥 Killing container...${NC}"
  docker kill crashy-demo 2>/dev/null || true
  echo -e "  ${YELLOW}→ Watch for the orange APPROVAL REQUIRED modal on the dashboard${NC}"
  echo -e "  ${YELLOW}→ Dashboard: ${DASHBOARD_URL}${NC}"
}

show_menu() {
  echo -e "${BOLD}Select a crash scenario:${NC}"
  echo ""
  echo -e "  ${CYAN}1${NC}) Exit Code 1  — Application crash (TypeError)"
  echo -e "  ${CYAN}2${NC}) Exit Code 137 — SIGKILL"
  echo -e "  ${CYAN}3${NC}) OOM Kill      — Memory limit exceeded"
  echo -e "  ${CYAN}4${NC}) Missing Env   — Required env var not set"
  echo -e "  ${CYAN}5${NC}) Manual Kill   — Shows Approve/Override modal"
  echo -e "  ${CYAN}r${NC}) Reset          — Restart crashy-demo healthy"
  echo -e "  ${CYAN}q${NC}) Quit"
  echo ""
  echo -ne "${BOLD}Choice: ${NC}"
}

# ─── Main loop ────────────────────────────────────────────────────────────────
print_header
check_services
build_target
start_healthy

while true; do
  show_menu
  read -r choice
  echo ""

  case "$choice" in
    1) scenario_exit1       ; echo ""; echo -e "${GREEN}Scenario triggered. Watch the dashboard!${NC}" ;;
    2) scenario_sigkill     ; echo ""; echo -e "${GREEN}Scenario triggered. Watch the dashboard!${NC}" ;;
    3) scenario_oom         ; echo ""; echo -e "${GREEN}Scenario triggered. Watch the dashboard!${NC}" ;;
    4) scenario_missing_env ; echo ""; echo -e "${GREEN}Scenario triggered. Watch the dashboard!${NC}" ;;
    5) scenario_manual_kill ; echo ""; echo -e "${GREEN}Scenario triggered. Watch the dashboard!${NC}" ;;
    r|R) start_healthy ;;
    q|Q) echo -e "${BLUE}Goodbye!${NC}"; exit 0 ;;
    *) echo -e "${RED}Invalid choice. Enter 1-5, r, or q.${NC}" ;;
  esac

  echo ""
  echo -ne "${YELLOW}Press ENTER to continue...${NC}"
  read -r
  clear
  print_header
done
