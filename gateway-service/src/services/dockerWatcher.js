const Docker = require("dockerode");
const axios  = require("axios");
const Incident = require("../models/Incident");
const { emit } = require("../socket/socketServer");
const logger   = require("../utils/logger");

// ─── In-memory container stats cache ─────────────────────────────────────────
let containerStatsCache = [];
let pollInterval = null;

// ─── Docker client factory ────────────────────────────────────────────────────
function createDockerClient() {
  const host = process.env.DOCKER_HOST || "";

  if (host.startsWith("tcp://")) {
    // Windows Docker Desktop TCP socket
    try {
      const url = new URL(host);
      logger.info(`Connecting to Docker via TCP: ${url.hostname}:${url.port}`);
      return new Docker({ host: url.hostname, port: Number(url.port), protocol: "http" });
    } catch (e) {
      logger.error("Invalid DOCKER_HOST URL:", host);
    }
  }

  // Linux / Mac — Unix socket
  logger.info("Connecting to Docker via Unix socket");
  return new Docker({ socketPath: "/var/run/docker.sock" });
}

// ─── Public API ───────────────────────────────────────────────────────────────
function getContainerStats() {
  return containerStatsCache;
}

// ─── Start watcher ────────────────────────────────────────────────────────────
async function startDockerWatcher() {
  const docker = createDockerClient();

  // Test connection with retries
  let connected = false;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await docker.ping();
      logger.success("Docker connection established");
      connected = true;
      break;
    } catch (err) {
      logger.warn(`Docker ping attempt ${attempt}/5 failed: ${err.message}`);
      if (attempt === 5) {
        logger.error(
          "Cannot connect to Docker after 5 attempts.\n" +
          "  Windows: enable 'Expose daemon on tcp://localhost:2375' in Docker Desktop Settings → General\n" +
          "  Linux/Mac: ensure /var/run/docker.sock is accessible"
        );
        return;
      }
      await sleep(3000);
    }
  }

  if (!connected) return;

  subscribeToEvents(docker);
  startPolling(docker);
}

// ─── Subscribe to Docker event stream ────────────────────────────────────────
function subscribeToEvents(docker) {
  docker.getEvents({}, (err, stream) => {
    if (err) {
      logger.error("Cannot subscribe to Docker events:", err.message);
      logger.warn("Retrying event subscription in 10s...");
      setTimeout(() => subscribeToEvents(docker), 10000);
      return;
    }

    logger.success("Docker event stream active — watching for container crashes");

    let lineBuffer = "";
    stream.on("data", async (chunk) => {
      lineBuffer += chunk.toString();
      const lines = lineBuffer.split("\n");
      lineBuffer = lines.pop(); // Retain incomplete line in buffer

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const event = JSON.parse(line);
          await handleDockerEvent(docker, event);
        } catch (_) {
          // Ignore incomplete or non-JSON telemetry lines
        }
      }
    });

    stream.on("error", (err) => {
      logger.error("Docker event stream error:", err.message);
    });

    stream.on("end", () => {
      logger.warn("Docker event stream ended — reconnecting in 5s...");
      setTimeout(() => subscribeToEvents(docker), 5000);
    });
  });
}

// ─── Crash loop tracking & rate limiter ──────────────────────────────────────
const containerCrashTimestamps = new Map(); // containerName -> number[]

function checkCrashAllowance(containerName) {
  const now = Date.now();
  const history = containerCrashTimestamps.get(containerName) || [];
  // Retain events from the past 60 minutes
  const recent = history.filter((ts) => now - ts < 3600 * 1000);

  // 1. Cooldown window: suppress duplicate events within 15 seconds
  const lastCrash = recent[recent.length - 1];
  if (lastCrash && now - lastCrash < 15000) {
    logger.warn(`Cooldown active for ${containerName} (${Math.round((now - lastCrash) / 1000)}s since last crash) — suppressing duplicate event`);
    return { allowed: false, reason: "cooldown" };
  }

  // 2. Flapping cap: maximum 5 crashes per hour
  if (recent.length >= 5) {
    logger.error(`Container ${containerName} has crashed ${recent.length} times in the last hour — escalation limit reached`);
    return { allowed: false, reason: "rate_limit_exceeded" };
  }

  recent.push(now);
  containerCrashTimestamps.set(containerName, recent);
  return { allowed: true };
}

// ─── Handle a single Docker event ────────────────────────────────────────────
async function handleDockerEvent(docker, event) {
  if (event.Type !== "container") return;

  const action        = event.Action;
  const containerId   = event.Actor?.ID?.slice(0, 12) || "unknown";
  const containerName = (event.Actor?.Attributes?.name || "unknown").replace(/^\//, "");
  const exitCode      = parseInt(event.Actor?.Attributes?.exitCode ?? "-1", 10);

  // Skip autoops's own containers to avoid feedback loops
  if (containerName.startsWith("autoops-")) return;

  if (action === "start") {
    logger.event(`Container started: ${containerName}`);
    updateContainerInCache(containerId, { status: "running" });
    emit("container:update", containerStatsCache);
    // Also broadcast a specific "container came back" event the dashboard listens for
    emit("container:restarted", { containerId, name: containerName, status: "running" });
    return;
  }

  if (action === "die") {
    // Ignore intentional stops or clean exits with code 0
    if (exitCode === 0) {
      logger.info(`Container stopped cleanly (exit code 0): ${containerName}`);
      updateContainerInCache(containerId, { status: "stopped", name: containerName });
      emit("container:update", containerStatsCache);
      return;
    }

    const check = checkCrashAllowance(containerName);
    if (!check.allowed) {
      if (check.reason === "rate_limit_exceeded") {
        emit("incident:failed", {
          containerName,
          reason: `Crash loop limit reached for ${containerName} (5 crashes/hr). Escalated for manual SRE intervention.`,
        });
      }
      return;
    }

    logger.crash(`Container crashed: ${containerName}  exit=${exitCode}`);
    await handleContainerCrash(docker, containerId, containerName, exitCode);
  }
}

// ─── Full crash handler ───────────────────────────────────────────────────────
async function handleContainerCrash(docker, containerId, containerName, exitCode) {
  // 1. Fetch last 100 lines of stderr
  const stderrLogs = await fetchContainerLogs(docker, containerId, containerName);

  // 2. Persist incident
  let incident;
  try {
    incident = await Incident.create({
      containerId,
      containerName,
      exitCode,
      stderrLogs,
      crashedAt: new Date(),
      status:    "detecting",
      agentStates: [{
        state:   "IDLE",
        message: `Crash detected — exit code ${exitCode}`,
      }],
    });
    logger.success(`Incident created: ${incident._id}`);
  } catch (dbErr) {
    logger.error("Failed to create incident in MongoDB:", dbErr.message);
    return;
  }

  // 3. Push crash alert to dashboard immediately
  const scenarioLabel = classifyScenario(exitCode, stderrLogs);
  emit("incident:new", {
    incidentId:    incident._id,
    containerName,
    exitCode,
    crashedAt:     incident.crashedAt,
    scenarioLabel,
  });

  // 4. Mark container as crashed in cache
  updateContainerInCache(containerId, { status: "crashed", name: containerName });
  emit("container:update", containerStatsCache);

  // 5. Forward to AI service (non-blocking — fire and return)
  forwardToAIService(incident, containerId, containerName, exitCode, stderrLogs);
}

// ─── Forward crash payload to AI service ─────────────────────────────────────
async function forwardToAIService(incident, containerId, containerName, exitCode, stderrLogs) {
  const payload = {
    incidentId:    incident._id.toString(),
    containerId,
    containerName,
    exitCode,
    stderrLogs,
  };

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await axios.post(
        `${process.env.AI_SERVICE_URL}/api/ai/analyze`,
        payload,
        {
          timeout: 10000,
          headers: { "x-internal-service-key": process.env.INTERNAL_SERVICE_KEY },
        }
      );
      logger.success(`Forwarded incident ${incident._id} to AI service`);
      return;
    } catch (err) {
      logger.warn(`AI service forward attempt ${attempt}/3 failed: ${err.message}`);
      if (attempt < 3) await sleep(2000 * attempt);
    }
  }

  // AI service unreachable after 3 attempts — mark failed
  logger.error(`AI service unreachable for incident ${incident._id} — marking failed`);
  try {
    await Incident.findByIdAndUpdate(incident._id, {
      status:  "failed",
      outcome: "failed",
    });
    emit("incident:failed", {
      incidentId: incident._id,
      reason:     "AI service unreachable",
    });
  } catch (e) {
    logger.error("Could not update incident status:", e.message);
  }
}

// ─── Fetch container logs ─────────────────────────────────────────────────────
async function fetchContainerLogs(docker, containerId, containerName) {
  try {
    const container = docker.getContainer(containerId);

    // Docker SDK returns a multiplexed stream — we need to demux it
    const rawBuffer = await container.logs({
      stdout: true,
      stderr: true,
      tail:   100,
      follow: false,
    });

    // Docker multiplexed stream: each frame has an 8-byte header
    // Header: [stream_type(1), 0,0,0, size(4 bytes BE)]
    let text = "";
    let offset = 0;
    const buf = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);

    while (offset < buf.length) {
      if (offset + 8 > buf.length) break;
      const frameSize = buf.readUInt32BE(offset + 4);
      offset += 8;
      if (frameSize > 0 && offset + frameSize <= buf.length) {
        text += buf.slice(offset, offset + frameSize).toString("utf8");
        offset += frameSize;
      } else {
        break;
      }
    }

    // Fallback: if demux produced nothing, use raw toString
    if (!text.trim()) {
      text = buf.toString("utf8");
    }

    const lines = text.split("\n").filter(Boolean);
    const last100 = lines.slice(-100).join("\n");
    logger.info(`Fetched ${lines.length} log lines for ${containerName}`);
    return last100.slice(0, 8000); // cap at 8KB

  } catch (err) {
    const msg = `[Could not fetch logs for ${containerName}: ${err.message}]`;
    logger.warn(msg);
    return msg;
  }
}

// ─── Poll container stats every 5 seconds ────────────────────────────────────
function startPolling(docker) {
  if (pollInterval) clearInterval(pollInterval);

  // Immediate first run
  pollContainerStats(docker);
  pollInterval = setInterval(() => pollContainerStats(docker), 5000);
}

async function pollContainerStats(docker) {
  try {
    const containers = await docker.listContainers({ all: false });

    const results = await Promise.allSettled(
      containers
        .filter((c) => {
          const name = (c.Names[0] || "").replace(/^\//, "");
          return !name.startsWith("autoops-"); // skip own containers
        })
        .map((c) => getOneContainerStat(docker, c))
    );

    containerStatsCache = results
      .filter((r) => r.status === "fulfilled" && r.value)
      .map((r) => r.value);

    emit("container:update", containerStatsCache);
  } catch (err) {
    // Docker unreachable during poll — don't crash the server
    logger.debug("Container poll error:", err.message);
  }
}

async function getOneContainerStat(docker, containerInfo) {
  const name = (containerInfo.Names[0] || "unknown").replace(/^\//, "");
  const shortId = containerInfo.Id.slice(0, 12);
  let cpu = 0;
  let mem = 0;
  let memMB = 0;
  let memLimitMB = 0;

  try {
    const container = docker.getContainer(containerInfo.Id);
    const stats = await container.stats({ stream: false });

    // CPU %
    const cpuDelta    = (stats.cpu_stats?.cpu_usage?.total_usage    || 0) -
                        (stats.precpu_stats?.cpu_usage?.total_usage  || 0);
    const systemDelta = (stats.cpu_stats?.system_cpu_usage           || 0) -
                        (stats.precpu_stats?.system_cpu_usage        || 0);
    const numCpus     = stats.cpu_stats?.online_cpus || 1;
    if (systemDelta > 0) {
      cpu = Math.round((cpuDelta / systemDelta) * numCpus * 100 * 10) / 10;
    }

    // Memory
    const memUsage = stats.memory_stats?.usage || 0;
    const memLimit = stats.memory_stats?.limit || 1;
    mem          = Math.round((memUsage / memLimit) * 100 * 10) / 10;
    memMB        = Math.round(memUsage / 1024 / 1024);
    memLimitMB   = Math.round(memLimit / 1024 / 1024);
  } catch (_) {
    // Stats not available for this container (e.g. just stopped)
  }

  return {
    containerId:  shortId,
    name,
    status:       containerInfo.State,
    image:        containerInfo.Image,
    cpu,
    mem,
    memMB,
    memLimitMB,
    uptime:       containerInfo.Status,
    ports:        containerInfo.Ports?.map((p) => `${p.PublicPort || ""}:${p.PrivatePort}/${p.Type}`).filter(Boolean),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function updateContainerInCache(containerId, updates) {
  const idx = containerStatsCache.findIndex(
    (c) => c.containerId === containerId || c.name === updates.name
  );
  if (idx !== -1) {
    containerStatsCache[idx] = { ...containerStatsCache[idx], ...updates };
  } else {
    // Container not yet in cache — add a stub entry
    containerStatsCache.push({
      containerId,
      name:   updates.name || containerId,
      status: updates.status || "unknown",
      cpu: 0, mem: 0, memMB: 0, memLimitMB: 0, uptime: "", image: "", ports: [],
      ...updates,
    });
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}


// Classify crash scenario from exit code and logs
function classifyScenario(exitCode, logs) {
  const l = (logs || "").toLowerCase();
  if (l.includes("eaddrinuse") || l.includes("address already in use"))
    return "Port Conflict — EADDRINUSE";
  if (l.includes("out of memory") || l.includes("heap limit") || exitCode === 137)
    return "Out of Memory — OOM Kill";
  if (l.includes("missing required") || l.includes("environment variable") || l.includes("env") && l.includes("not set"))
    return "Missing Config — Bad Environment";
  if (l.includes("typeerror") || l.includes("cannot read properties") || l.includes("is not a function"))
    return "TypeError — Code Bug";
  if (l.includes("syntaxerror"))
    return "Syntax Error — Code Bug";
  if (l.includes("econnrefused") || l.includes("connection refused"))
    return "Database Connection Failed";
  if (exitCode === 1)
    return "Application Error — Exit Code 1";
  if (exitCode === 137)
    return "Forceful Kill — Exit Code 137";
  return `Container Crash — Exit Code ${exitCode}`;
}

module.exports = { startDockerWatcher, getContainerStats };
