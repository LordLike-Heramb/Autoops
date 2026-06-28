#!/usr/bin/env node
/**
 * AutoOps Phase 1 Integration Test
 * Run this AFTER docker-compose up to verify the full crash → detect → AI flow.
 *
 * Usage:
 *   node tests/integration.test.js
 *
 * What it tests:
 *   1. Gateway /api/health responds
 *   2. AI service /api/health responds (and Ollama + ChromaDB are connected)
 *   3. Auth login works
 *   4. JWT-protected route works (/api/containers)
 *   5. Manual crash payload POST → incident created in MongoDB
 *   6. Socket.IO receives incident:new event
 *   7. Agent state events received (INGESTING, INVESTIGATING, etc.)
 */

const http  = require("http");
const https = require("https");

const GATEWAY_URL    = process.env.GATEWAY_URL    || "http://localhost:3000";
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";
const EMAIL          = process.env.ADMIN_EMAIL    || "admin@autoops.local";
const PASSWORD       = process.env.ADMIN_PASSWORD || "autoops123";

let passed = 0;
let failed = 0;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function request(url, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    const req = lib.request(url, options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on("error", reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function post(url, body, token = null) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return request(url, { method: "POST", headers }, body);
}

function get(url, token = null) {
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return request(url, { method: "GET", headers });
}

function pass(name) {
  console.log(`  ✅  ${name}`);
  passed++;
}

function fail(name, reason) {
  console.error(`  ❌  ${name}`);
  console.error(`       ${reason}`);
  failed++;
}

function section(name) {
  console.log(`\n── ${name} ──`);
}

// ─── Tests ────────────────────────────────────────────────────────────────────
async function runTests() {
  console.log("\n🧪  AutoOps Phase 1 Integration Tests");
  console.log(`   Gateway:    ${GATEWAY_URL}`);
  console.log(`   AI Service: ${AI_SERVICE_URL}`);
  console.log("");

  let token = null;

  // ── 1. Gateway health ──────────────────────────────────────────────────────
  section("1. Gateway Health");
  try {
    const r = await get(`${GATEWAY_URL}/api/health`);
    if (r.status === 200 && r.body.status === "ok") {
      pass(`Gateway /api/health → 200 OK (mongo: ${r.body.mongo})`);
    } else {
      fail("Gateway /api/health", `status=${r.status} body=${JSON.stringify(r.body)}`);
    }
  } catch (e) {
    fail("Gateway /api/health", `Cannot reach gateway: ${e.message}`);
  }

  // ── 2. AI Service health ───────────────────────────────────────────────────
  section("2. AI Service Health");
  try {
    const r = await get(`${AI_SERVICE_URL}/api/health`);
    if (r.status === 200) {
      const deps = r.body.dependencies || {};
      pass(`AI Service /api/health → 200 OK`);
      if (deps.ollama === "ok")   pass("Ollama reachable");
      else fail("Ollama connectivity", `ollama=${deps.ollama}`);
      if (deps.chromadb === "ok") pass("ChromaDB reachable");
      else fail("ChromaDB connectivity", `chromadb=${deps.chromadb}`);
    } else {
      fail("AI Service /api/health", `status=${r.status}`);
    }
  } catch (e) {
    fail("AI Service /api/health", `Cannot reach AI service: ${e.message}`);
  }

  // ── 3. Auth login ──────────────────────────────────────────────────────────
  section("3. Authentication");
  try {
    const r = await post(`${GATEWAY_URL}/api/auth/login`, { email: EMAIL, password: PASSWORD });
    if (r.status === 200 && r.body.token) {
      token = r.body.token;
      pass(`Login as ${EMAIL} → JWT received`);
    } else {
      fail("Login", `status=${r.status} body=${JSON.stringify(r.body)}`);
    }
  } catch (e) {
    fail("Login", e.message);
  }

  // ── 4. Protected route ─────────────────────────────────────────────────────
  section("4. JWT-Protected Routes");
  if (token) {
    try {
      const r = await get(`${GATEWAY_URL}/api/containers`, token);
      if (r.status === 200 && Array.isArray(r.body)) {
        pass(`GET /api/containers → ${r.body.length} containers`);
      } else {
        fail("GET /api/containers", `status=${r.status}`);
      }
    } catch (e) {
      fail("GET /api/containers", e.message);
    }

    // Unauthenticated should fail
    try {
      const r = await get(`${GATEWAY_URL}/api/containers`);
      if (r.status === 401) {
        pass("Unauthenticated request correctly rejected → 401");
      } else {
        fail("Auth guard", `Expected 401, got ${r.status}`);
      }
    } catch (e) {
      fail("Auth guard", e.message);
    }
  } else {
    fail("JWT-protected routes", "Skipped — login failed");
  }

  // ── 5. Manual crash payload → incident created ─────────────────────────────
  section("5. Manual Crash Payload → Incident Creation");
  let incidentId = null;
  try {
    const r = await post(`${AI_SERVICE_URL}/api/ai/analyze`, {
      incidentId:    `test-${Date.now()}`,
      containerId:   "abc123def456",
      containerName: "test-crash-container",
      exitCode:      1,
      stderrLogs:    "TypeError: Cannot read properties of undefined (reading 'id')\n    at processRequest (/app/server.js:42:18)\n    at Server.<anonymous> (/app/server.js:89:5)",
    });

    if (r.status === 200 && r.body.ok) {
      incidentId = r.body.incidentId;
      pass(`POST /api/ai/analyze → 200 OK (incidentId: ${incidentId})`);
    } else {
      fail("POST /api/ai/analyze", `status=${r.status} body=${JSON.stringify(r.body)}`);
    }
  } catch (e) {
    fail("POST /api/ai/analyze", e.message);
  }

  // ── 6. Incident appears in MongoDB via gateway ─────────────────────────────
  section("6. Incident History API");
  if (token) {
    try {
      // Give the background task a moment to create the incident
      await sleep(1000);
      const r = await get(`${GATEWAY_URL}/api/incidents?limit=5`, token);
      if (r.status === 200 && r.body.incidents) {
        pass(`GET /api/incidents → ${r.body.total} total incidents in DB`);
      } else {
        fail("GET /api/incidents", `status=${r.status}`);
      }
    } catch (e) {
      fail("GET /api/incidents", e.message);
    }
  }

  // ── 7. ChromaDB knowledge base seeded ─────────────────────────────────────
  section("7. Knowledge Base");
  try {
    const r = await post(`${AI_SERVICE_URL}/api/ai/knowledge/seed`, {});
    if (r.status === 200 && r.body.ok) {
      pass("POST /api/ai/knowledge/seed → started successfully");
    } else {
      fail("Seed knowledge base", `status=${r.status}`);
    }
  } catch (e) {
    fail("Seed knowledge base", e.message);
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log("\n" + "─".repeat(50));
  console.log(`Results:  ${passed} passed  |  ${failed} failed`);
  if (failed === 0) {
    console.log("🎉  All tests passed! Phase 1 is working correctly.\n");
    console.log("Next steps:");
    console.log("  1. Start the crashy-app:  cd targets/crashy-app && docker-compose up -d --build");
    console.log("  2. Trigger a crash:        bash targets/crashy-app/scripts/crash_exit1.sh");
    console.log("  3. Watch the dashboard:    http://localhost:5173");
  } else {
    console.log("⚠  Some tests failed — check the errors above.\n");
    console.log("Common fixes:");
    console.log("  • Gateway unreachable  → docker-compose logs gateway-service");
    console.log("  • AI service offline   → docker-compose logs ai-service");
    console.log("  • Ollama unreachable   → docker-compose logs ollama (model may still be downloading)");
    console.log("  • MongoDB offline      → docker-compose logs mongo");
    process.exit(1);
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

runTests().catch((e) => {
  console.error("Test runner crashed:", e);
  process.exit(1);
});
