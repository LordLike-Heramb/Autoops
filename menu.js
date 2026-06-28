#!/usr/bin/env node
const { execSync, spawn } = require("child_process");
const http    = require("http");
const readline = require("readline");
const path    = require("path");

const C = { reset:"\x1b[0m", bold:"\x1b[1m", dim:"\x1b[2m", red:"\x1b[31m", green:"\x1b[32m", yellow:"\x1b[33m", cyan:"\x1b[36m" };
const b = t => `${C.bold}${t}${C.reset}`;
const g = t => `${C.green}${t}${C.reset}`;
const r = t => `${C.red}${t}${C.reset}`;
const y = t => `${C.yellow}${t}${C.reset}`;
const c = t => `${C.cyan}${t}${C.reset}`;
const d = t => `${C.dim}${t}${C.reset}`;

const SCENARIOS = [
  {
    key:"typeerror", label:"TypeError — Code Bug", endpoint:"/crash/typeerror",
    desc:["App throws an unhandled TypeError — trying to read a property from undefined.","This is the most common crash in Node.js apps. One missing null-check crashes the whole server.","Real example: user.id crashes when user object was never loaded from the database."],
    whatAISees:"Exit code 1  •  TypeError: Cannot read properties of undefined",
    expectedFix:"docker restart crashy-demo  (LOW risk — auto-approved, no human needed)",
  },
  {
    key:"oom", label:"Out of Memory — OOM Kill", endpoint:"/crash/oom",
    desc:["The app leaks memory until the OS forcefully kills it with SIGKILL.","Docker reports exit code 137 — the kernel's OOM killer fired.","Common in production when arrays or caches grow without limits."],
    whatAISees:"Exit code 137  •  FATAL ERROR: Reached heap limit",
    expectedFix:"docker restart crashy-demo  (LOW risk — auto-approved)",
  },
  {
    key:"port", label:"Port Conflict — Address In Use", endpoint:"/crash/port",
    desc:["The app tries to listen on port 4000 but another process owns it.","Produces EADDRINUSE error — cannot bind to the address.","Happens when a previous instance didn't shut down cleanly."],
    whatAISees:"Exit code 1  •  Error: listen EADDRINUSE :::4000",
    expectedFix:"docker restart crashy-demo  (LOW risk — auto-approved)",
  },
  {
    key:"config", label:"Missing Config — Bad Environment", endpoint:"/crash/config",
    desc:["The app starts but immediately exits — required environment variables are missing.","DATABASE_URL, REDIS_HOST, API_SECRET are not configured.","AI correctly diagnoses this but knows it cannot auto-fix missing env vars."],
    whatAISees:"Exit code 1  •  Missing required environment variable: DATABASE_URL",
    expectedFix:"Notify SRE — cannot auto-fix (needs human to set env vars)",
  },
];

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function httpGet(url) {
  return new Promise(resolve => {
    http.get(url, { timeout: 3000 }, res => {
      res.resume();
      resolve({ ok: res.statusCode < 400, status: res.statusCode });
    }).on("error", () => resolve({ ok: false, status: 0 }));
  });
}

function ask(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, ans => { rl.close(); resolve(ans.trim()); }));
}

function cls() { process.stdout.write("\x1bc"); }

function header() {
  cls();
  console.log("");
  console.log(b(c("  ╔══════════════════════════════════════════════╗")));
  console.log(b(c("  ║                                              ║")));
  console.log(b(c("  ║    AutoOps — Self-Healing Infrastructure     ║")));
  console.log(b(c("  ║                                              ║")));
  console.log(b(c("  ╚══════════════════════════════════════════════╝")));
  console.log("");
}

async function status() {
  const gw   = await httpGet("http://localhost:3000/api/health");
  const ai   = await httpGet("http://localhost:8000/api/health");
  const demo = await httpGet("http://localhost:4000/health");
  console.log(d("  Services:"));
  console.log(`    Dashboard  ${gw.ok   ? g("● running") : r("● offline")}   ${d("http://localhost:5173")}`);
  console.log(`    Gateway    ${gw.ok   ? g("● running") : r("● offline")}   ${d("http://localhost:3000")}`);
  console.log(`    AI Service ${ai.ok   ? g("● running") : r("● offline")}   ${d("http://localhost:8000")}`);
  console.log(`    Demo App   ${demo.ok ? g("● running") : r("● offline")}   ${d("http://localhost:4000")}`);
  console.log("");
  return { gw: gw.ok, ai: ai.ok, demo: demo.ok };
}

async function mainMenu() {
  header();
  const s = await status();
  console.log(b("  Choose an option:"));
  console.log("");
  console.log(`  ${b(g("1"))}  Start AutoOps              ${d("docker-compose up --build -d")}`);
  console.log(`  ${b(y("2"))}  Trigger a crash            ${d("pick from 4 crash scenarios")}`);
  console.log(`  ${b(c("3"))}  Reset demo app             ${d("restart crashy-demo healthy")}`);
  console.log(`  ${b(d("4"))}  Stop AutoOps               ${d("docker-compose down")}`);
  console.log(`  ${b(d("5"))}  View logs                  ${d("see what each service is doing")}`);
  console.log(`  ${b(d("0"))}  Exit`);
  console.log("");
  const ch = await ask("  → ");
  if (ch === "1") await doStart();
  else if (ch === "2") await doCrashMenu(s);
  else if (ch === "3") await doReset();
  else if (ch === "4") await doStop();
  else if (ch === "5") await doLogs();
  else if (ch === "0") { console.log(""); console.log(g("  Goodbye!")); console.log(""); process.exit(0); }
  else await mainMenu();
}

async function doStart() {
  header();
  console.log(b(g("  Starting AutoOps...")));
  console.log("");
  console.log(d("  Command: docker-compose up --build -d"));
  console.log(d("  First time: downloads Ollama AI model (~2 GB) — wait 10–20 min"));
  console.log("");
  const proc = spawn("docker-compose", ["up", "--build", "-d"], { cwd: __dirname, stdio: "inherit", shell: true });
  proc.on("close", async code => {
    console.log("");
    if (code === 0) {
      console.log(g("  ✅ All services started!"));
      console.log("");
      console.log(b("  Next:"));
      console.log(`     1. Open ${b(c("http://localhost:5173"))} in your browser`);
      console.log(`     2. Login: ${b("admin@autoops.local")} / ${b("autoops123")}`);
      console.log(`     3. Come back here, pick ${b("2")} to trigger a crash`);
      console.log("");
      console.log(d("  If AI Service shows offline, Ollama is still loading. Wait 2–3 min."));
    } else {
      console.log(r("  ❌ Error starting. Run:  docker-compose down  then try again."));
    }
    console.log("");
    await ask("  Press Enter to return to menu...");
    mainMenu();
  });
}

async function doCrashMenu(s) {
  header();
  const fresh = await status();
  if (!fresh.demo) {
    console.log(r("  ❌ Demo app is not running!"));
    console.log(`  Start AutoOps first: pick ${b("1")} from the main menu.`);
    console.log("");
    await ask("  Press Enter to go back...");
    return mainMenu();
  }
  console.log(b("  Pick a crash scenario:"));
  console.log("");
  SCENARIOS.forEach((s, i) => {
    console.log(`  ${b(y(String(i+1)))}  ${b(s.label)}`);
    console.log(`     ${d(s.desc[0])}`);
    console.log("");
  });
  console.log(`  ${b(d("0"))}  Back`);
  console.log("");
  const ch = await ask("  → ");
  if (ch === "0") return mainMenu();
  const idx = parseInt(ch) - 1;
  if (isNaN(idx) || idx < 0 || idx >= SCENARIOS.length) return doCrashMenu(s);
  await doTrigger(SCENARIOS[idx]);
}

async function doTrigger(sc) {
  header();
  console.log(b(y(`  Scenario: ${sc.label}`)));
  console.log("");
  sc.desc.forEach(l => console.log(`  ${l}`));
  console.log("");
  console.log(`  ${d("What the AI will see:")}    ${sc.whatAISees}`);
  console.log(`  ${d("Expected AI action:")}      ${sc.expectedFix}`);
  console.log("");
  console.log(`  ${b("Dashboard:")} ${c("http://localhost:5173")}`);
  console.log("");
  for (let i = 3; i >= 1; i--) {
    process.stdout.write(`\r  ${r(`Triggering in ${i}...`)}   `);
    await sleep(1000);
  }
  process.stdout.write(`\r  ${r("💥 Crash triggered!        ")}\n`);
  console.log("");
  await httpGet(`http://localhost:4000${sc.endpoint}`);
  console.log(b("  What happens now on the dashboard:"));
  console.log("");
  console.log(`  ${c("1")}  crashy-demo card turns ${r("RED")}`);
  console.log(`  ${c("2")}  Pipeline panel slides in on the right`);
  console.log(`  ${c("3")}  Each step lights up: Detected → Searching → AI Thinking → Fix → Verify`);
  console.log(`  ${c("4")}  Click any step → see crash logs, AI thinking (word by word), output`);
  console.log(`  ${c("5")}  Container auto-restarts`);
  console.log(`  ${c("6")}  Card turns ${g("GREEN")} — Healed! banner appears`);
  console.log(`  ${c("7")}  Final summary: what crashed → why → what was done → time taken`);
  console.log("");
  console.log(d("  Full healing takes 25–45 seconds. After demo, pick 3 (Reset) to go again."));
  console.log("");
  await ask("  Press Enter to return to menu...");
  mainMenu();
}

async function doReset() {
  header();
  console.log(b(c("  Resetting demo app to healthy state...")));
  console.log("");
  try {
    execSync("docker restart crashy-demo", { stdio: "pipe", cwd: __dirname, shell: true });
    console.log(g("  ✅ crashy-demo restarted!"));
    await sleep(2000);
    const h = await httpGet("http://localhost:4000/health");
    console.log(h.ok ? g("  ✅ Demo app is healthy and running") : y("  ⚠  App is starting up — wait a few seconds"));
  } catch {
    console.log(r("  ❌ Could not restart. Is AutoOps running? Pick option 1 first."));
  }
  console.log("");
  console.log(`  Dashboard: ${c("http://localhost:5173")}`);
  console.log(`  Pick option ${b("2")} to trigger another crash scenario.`);
  console.log("");
  await ask("  Press Enter to return to menu...");
  mainMenu();
}

async function doStop() {
  header();
  console.log(b(r("  Stopping all AutoOps services...")));
  console.log("");
  const proc = spawn("docker-compose", ["down"], { cwd: __dirname, stdio: "inherit", shell: true });
  proc.on("close", async () => {
    console.log("");
    console.log(g("  ✅ All services stopped. Your data is saved."));
    console.log(`  Run ${b("npm run menu")} → option 1 to start again.`);
    console.log("");
    await ask("  Press Enter to return to menu...");
    mainMenu();
  });
}

async function doLogs() {
  header();
  console.log(b("  Which service?"));
  console.log("");
  console.log(`  ${b("1")}  AI Service   ${d("LangGraph, diagnosis, LLM calls")}`);
  console.log(`  ${b("2")}  Gateway      ${d("Docker watcher, crash detection")}`);
  console.log(`  ${b("3")}  Demo App     ${d("crashy-demo container")}`);
  console.log(`  ${b("4")}  Ollama       ${d("AI model status")}`);
  console.log(`  ${b("0")}  Back`);
  console.log("");
  const ch = await ask("  → ");
  const svc = { "1":"ai-service", "2":"gateway-service", "3":"crashy-demo", "4":"ollama" };
  if (!svc[ch]) return mainMenu();
  console.log("");
  console.log(d(`  Last 40 lines of ${svc[ch]}. Press Ctrl+C to stop.`));
  console.log("");
  try { execSync(`docker-compose logs --tail=40 ${svc[ch]}`, { cwd: __dirname, stdio: "inherit", shell: true }); } catch {}
  console.log("");
  await ask("  Press Enter to return to menu...");
  mainMenu();
}

mainMenu().catch(console.error);
