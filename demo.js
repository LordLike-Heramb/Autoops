#!/usr/bin/env node
/**
 * AutoOps Auto Demo Mode
 * Run: npm run demo
 *
 * Triggers all 4 crash scenarios one by one automatically.
 * Each scenario waits until the container is healed before starting the next.
 * Perfect for unattended viva demos.
 */

const http     = require("http");
const { io }   = require("socket.io-client");

const GATEWAY  = process.env.GATEWAY_URL    || "http://localhost:3000";
const EMAIL    = process.env.ADMIN_EMAIL    || "admin@autoops.local";
const PASSWORD = process.env.ADMIN_PASSWORD || "autoops123";

const C = {
  reset:"\x1b[0m", bold:"\x1b[1m", dim:"\x1b[2m",
  red:"\x1b[31m", green:"\x1b[32m", yellow:"\x1b[33m", cyan:"\x1b[36m",
};
const b = t => `${C.bold}${t}${C.reset}`;
const g = t => `${C.green}${t}${C.reset}`;
const r = t => `${C.red}${t}${C.reset}`;
const y = t => `${C.yellow}${t}${C.reset}`;
const c = t => `${C.cyan}${t}${C.reset}`;
const d = t => `${C.dim}${t}${C.reset}`;

const SCENARIOS = [
  { label: "TypeError — Code Bug",        endpoint: "/crash/typeerror", waitSeconds: 90 },
  { label: "Out of Memory — OOM Kill",    endpoint: "/crash/oom",       waitSeconds: 90 },
  { label: "Port Conflict — EADDRINUSE",  endpoint: "/crash/port",      waitSeconds: 90 },
  { label: "Missing Config — Bad Env",    endpoint: "/crash/config",    waitSeconds: 90 },
];

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function httpPost(path, body, token) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const opts = {
      hostname: "localhost", port: 3000,
      path, method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(data),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
    const req = http.request(opts, res => {
      let d = ""; res.on("data", c => d += c);
      res.on("end", () => { try { resolve(JSON.parse(d)); } catch { resolve(d); } });
    });
    req.on("error", reject);
    req.write(data); req.end();
  });
}

async function httpGet(url) {
  return new Promise(resolve => {
    http.get(url, { timeout: 4000 }, res => {
      res.resume();
      resolve({ ok: res.statusCode < 400 });
    }).on("error", () => resolve({ ok: false }));
  });
}

async function triggerCrash(endpoint) {
  return new Promise(resolve => {
    const req = http.get(`http://localhost:4000${endpoint}`, { timeout: 3000 }, res => {
      res.resume(); resolve(true);
    });
    req.on("error", () => resolve(true)); // crash kills server = expected
    req.on("timeout", () => { req.destroy(); resolve(true); });
  });
}

async function resetApp() {
  return new Promise(resolve => {
    const { execSync } = require("child_process");
    try { execSync("docker restart crashy-demo", { stdio: "pipe", timeout: 15000 }); } catch {}
    setTimeout(resolve, 3000);
  });
}

async function waitForHeal(socket, timeout = 90000) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve("timeout"), timeout);
    socket.once("incident:healed", (data) => {
      clearTimeout(timer);
      resolve("healed");
    });
    socket.once("incident:failed", (data) => {
      clearTimeout(timer);
      resolve("failed");
    });
  });
}

async function main() {
  console.clear();
  console.log("");
  console.log(b(c("  ╔══════════════════════════════════════════════╗")));
  console.log(b(c("  ║    AutoOps — Automatic Demo Mode             ║")));
  console.log(b(c("  ╚══════════════════════════════════════════════╝")));
  console.log("");
  console.log(`  Dashboard: ${c("http://localhost:5173")}`);
  console.log(`  Keep it open — watch it run automatically!`);
  console.log("");

  // Check services
  const gw   = await httpGet("http://localhost:3000/api/health");
  const demo = await httpGet("http://localhost:4000/health");
  if (!gw.ok) {
    console.log(r("  ❌ Gateway is not running. Run: npm run menu → option 1"));
    process.exit(1);
  }
  if (!demo.ok) {
    console.log(r("  ❌ Demo app is not running. Run: npm run menu → option 1"));
    process.exit(1);
  }

  // Login and connect socket
  const loginRes = await httpPost("/api/auth/login", { email: EMAIL, password: PASSWORD });
  const token = loginRes.token;
  if (!token) { console.log(r("  ❌ Login failed")); process.exit(1); }

  const socket = io(GATEWAY, { auth: { token } });
  await new Promise(r => socket.on("connect", r));
  console.log(g("  ✅ Connected to AutoOps dashboard\n"));

  // Run all scenarios
  for (let i = 0; i < SCENARIOS.length; i++) {
    const sc = SCENARIOS[i];
    console.log(`  ${b(c(`Scenario ${i+1}/${SCENARIOS.length}`))}  ${b(sc.label)}`);
    console.log(d("  ─────────────────────────────────────────────"));

    // Reset app to healthy state first
    process.stdout.write("  Resetting demo app... ");
    await resetApp();
    console.log(g("ready"));

    // 5 second pause so evaluator can see healthy state
    for (let t = 5; t >= 1; t--) {
      process.stdout.write(`\r  ${y(`Triggering in ${t}s...`)}  `);
      await sleep(1000);
    }
    process.stdout.write(`\r  ${r("💥 Crashing now!          ")}\n`);
    await triggerCrash(sc.endpoint);
    console.log("");
    console.log(d("  AutoOps is working... watch the dashboard"));

    // Wait for heal or timeout
    const result = await waitForHeal(socket, sc.waitSeconds * 1000);
    console.log("");
    if (result === "healed") {
      console.log(g(`  ✅ Healed! Moving to next scenario...\n`));
    } else if (result === "failed") {
      console.log(y(`  ⚠ Healing failed. Continuing to next scenario...\n`));
    } else {
      console.log(y(`  ⏱ Timed out after ${sc.waitSeconds}s. Continuing...\n`));
    }

    // Pause between scenarios
    if (i < SCENARIOS.length - 1) {
      for (let t = 10; t >= 1; t--) {
        process.stdout.write(`\r  ${d(`Next scenario in ${t}s...`)}  `);
        await sleep(1000);
      }
      process.stdout.write("\r" + " ".repeat(40) + "\r");
    }
  }

  console.log(b(g("  ✅ All 4 scenarios complete!")));
  console.log(`  Check the Incident History page for the full log.`);
  console.log("");
  socket.disconnect();
  process.exit(0);
}

main().catch(e => { console.error(r("Demo error:"), e.message); process.exit(1); });
