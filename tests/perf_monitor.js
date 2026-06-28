#!/usr/bin/env node
/**
 * AutoOps Performance Monitor
 * Measures end-to-end heal time across multiple crash scenarios.
 *
 * Usage: node tests/perf_monitor.js
 *
 * Connects via Socket.IO and records:
 *   - Time from incident:new to incident:healed
 *   - Time between each agent state transition
 */

const { io } = require("socket.io-client");
const http    = require("http");

const GATEWAY_URL = process.env.GATEWAY_URL || "http://localhost:3000";
const EMAIL       = process.env.ADMIN_EMAIL    || "admin@autoops.local";
const PASSWORD    = process.env.ADMIN_PASSWORD || "autoops123";

async function login() {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ email: EMAIL, password: PASSWORD });
    const req  = http.request(
      `${GATEWAY_URL}/api/auth/login`,
      { method: "POST", headers: { "Content-Type": "application/json" } },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try { resolve(JSON.parse(data).token); }
          catch { reject(new Error("Login failed")); }
        });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function monitor() {
  console.log("\n📊  AutoOps Performance Monitor");
  console.log(`    Gateway: ${GATEWAY_URL}\n`);

  const token  = await login();
  console.log("✅  Authenticated\n");

  const socket = io(GATEWAY_URL, { auth: { token } });

  const incidents = {}; // incidentId → { start, states }

  socket.on("connect", () => {
    console.log("🔌  Connected to Socket.IO — waiting for crashes...\n");
    console.log("    Trigger a crash now: bash targets/crashy-app/scripts/demo_runner.sh\n");
  });

  socket.on("incident:new", (data) => {
    const { incidentId, containerName, exitCode } = data;
    const start = Date.now();
    incidents[incidentId] = { start, containerName, exitCode, states: [] };
    console.log(`💥  [${ts()}] CRASH  ${containerName}  exit=${exitCode}  id=${incidentId}`);
  });

  socket.on("agent:state", (data) => {
    const { incidentId, state, message } = data;
    const inc = incidents[incidentId];
    if (!inc) return;
    const elapsed = ((Date.now() - inc.start) / 1000).toFixed(1);
    inc.states.push({ state, elapsed });
    console.log(`   [+${elapsed.padStart(5)}s]  ${state.padEnd(25)}  ${message?.slice(0, 60) || ""}`);
  });

  socket.on("incident:healed", (data) => {
    const { incidentId, containerName, durationMs } = data;
    const inc = incidents[incidentId];
    if (!inc) return;
    const totalSecs = (durationMs / 1000).toFixed(1);
    console.log(`\n✅  HEALED  ${containerName}  total=${totalSecs}s`);
    console.log("─".repeat(55));

    console.log("\nState transition breakdown:");
    let prev = 0;
    inc.states.forEach((s) => {
      const sinceLastState = (parseFloat(s.elapsed) - prev).toFixed(1);
      console.log(`  ${s.state.padEnd(28)} +${sinceLastState}s  (at ${s.elapsed}s)`);
      prev = parseFloat(s.elapsed);
    });

    const target = 60;
    console.log(`\nTarget: <${target}s  |  Actual: ${totalSecs}s  |  ${parseFloat(totalSecs) < target ? "✅ PASS" : "⚠ SLOW"}`);
    console.log("─".repeat(55));
    console.log("\nWaiting for next crash...\n");
  });

  socket.on("incident:failed", (data) => {
    const { incidentId, reason } = data;
    const inc = incidents[incidentId];
    if (!inc) return;
    const elapsed = ((Date.now() - inc.start) / 1000).toFixed(1);
    console.log(`❌  FAILED  ${inc.containerName}  at ${elapsed}s  reason: ${reason}`);
    console.log("─".repeat(55) + "\n");
  });

  socket.on("disconnect", () => {
    console.log("\n🔌  Disconnected from Socket.IO");
    process.exit(0);
  });
}

function ts() {
  return new Date().toLocaleTimeString("en-IN");
}

monitor().catch((e) => {
  console.error("Monitor failed:", e.message);
  process.exit(1);
});
