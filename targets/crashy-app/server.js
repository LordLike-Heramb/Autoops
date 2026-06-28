const http = require("http");

const PORT        = process.env.PORT        || 4000;
const CRASH_MODE  = process.env.CRASH_MODE  || "none";

// ─── Realistic error logs per scenario ───────────────────────────────────────

const ERRORS = {
  typeerror: [
    "TypeError: Cannot read properties of undefined (reading 'userId')",
    "    at validateRequest (/app/routes/auth.js:34:22)",
    "    at Layer.handle [as handle_request] (/app/node_modules/express/lib/router/layer.js:95:5)",
    "    at next (/app/node_modules/express/lib/router/route.js:137:13)",
    "    at Route.dispatch (/app/node_modules/express/lib/router/route.js:112:3)",
    "    at Layer.handle [as handle_request] (/app/node_modules/express/lib/router/layer.js:95:5)",
    "Node.js v20.11.0",
    "Unhandled promise rejection — process will exit",
  ],
  oom: [
    "FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory",
    " 1: 0xb7c2e0 node::Abort() [node]",
    " 2: 0xa9149e node::FatalError(char const*, char const*) [node]",
    " 3: 0xd9440e v8::Utils::ReportOOMFailure(v8::internal::Isolate*, char const*, bool) [node]",
    " 4: 0xd94710 v8::internal::V8::FatalProcessOutOfMemory(v8::internal::Isolate*, char const*, bool) [node]",
    "Heap used: 2048 MB / Limit: 2048 MB",
    "Aborted (core dumped)",
  ],
  port: [
    "Error: listen EADDRINUSE: address already in use :::4000",
    "    at Server.setupListenHandle [as _listen2] (node:net:1740:16)",
    "    at listenInCluster (node:net:1788:12)",
    "    at Server.listen (node:net:1876:7)",
    "    at Function.listen (/app/node_modules/express/lib/application.js:635:24)",
    "    at Object.<anonymous> (/app/server.js:12:5)",
    "Emitted 'error' event on Server instance at:",
    "    at emitErrorNT (node:net:1767:8)",
  ],
  config: [
    "Error: Missing required environment variable: DATABASE_URL",
    "    at validateConfig (/app/config/index.js:18:11)",
    "    at Object.<anonymous> (/app/server.js:5:1)",
    "Configuration validation failed. The following variables are required:",
    "  - DATABASE_URL (MongoDB connection string)",
    "  - REDIS_HOST   (Cache server hostname)",
    "  - API_SECRET   (Authentication secret key)",
    "Cannot start server without valid configuration. Exiting.",
  ],
};

// ─── Crash on startup modes ───────────────────────────────────────────────────
if (CRASH_MODE === "oom") {
  ERRORS.oom.forEach(l => console.error(l));
  const leak = [];
  setInterval(() => {
    leak.push(Buffer.alloc(10 * 1024 * 1024)); // 10 MB chunks
    console.error(`Memory usage: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)} MB`);
  }, 200);
  setTimeout(() => { console.error("FATAL ERROR: Reached heap limit"); process.exit(137); }, 3000);
}

if (CRASH_MODE === "config") {
  ERRORS.config.forEach(l => console.error(l));
  process.exit(1);
}

if (CRASH_MODE === "port") {
  ERRORS.port.forEach(l => console.error(l));
  process.exit(1);
}

// ─── HTTP server (healthy mode + on-demand crash endpoints) ──────────────────
const server = http.createServer((req, res) => {
  // Health check
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", mode: CRASH_MODE, uptime: process.uptime() }));
    return;
  }

  // Trigger TypeError crash on demand
  if (req.url === "/crash/typeerror" || req.url === "/crash") {
    ERRORS.typeerror.forEach(l => console.error(l));
    res.writeHead(200);
    res.end("Crashing with TypeError in 300ms...");
    setTimeout(() => process.exit(1), 300);
    return;
  }

  // Trigger OOM crash on demand
  if (req.url === "/crash/oom") {
    ERRORS.oom.forEach(l => console.error(l));
    res.writeHead(200);
    res.end("Crashing with OOM in 3s...");
    const leak = [];
    setInterval(() => { leak.push(Buffer.alloc(50 * 1024 * 1024)); }, 100);
    setTimeout(() => process.exit(137), 3000);
    return;
  }

  // Trigger port conflict crash on demand
  if (req.url === "/crash/port") {
    ERRORS.port.forEach(l => console.error(l));
    res.writeHead(200);
    res.end("Crashing with port conflict...");
    setTimeout(() => process.exit(1), 300);
    return;
  }

  // Trigger config crash on demand
  if (req.url === "/crash/config") {
    ERRORS.config.forEach(l => console.error(l));
    res.writeHead(200);
    res.end("Crashing with config error...");
    setTimeout(() => process.exit(1), 300);
    return;
  }

  // Default
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end(`AutoOps Demo App — running healthy on port ${PORT}\nCrash endpoints: /crash/typeerror  /crash/oom  /crash/port  /crash/config\n`);
});

server.listen(PORT, () => {
  console.log(`✅ AutoOps demo app running on port ${PORT}`);
});
