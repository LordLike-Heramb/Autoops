require("dotenv").config();
const express  = require("express");
const http     = require("http");
const cors     = require("cors");
const mongoose = require("mongoose");
const logger   = require("./utils/logger");
const { validateStartup }  = require("./utils/startup");
const { initSocket }       = require("./socket/socketServer");
const authRoutes            = require("./routes/auth");
const containerRoutes       = require("./routes/containers");
const incidentRoutes        = require("./routes/incidents");
const internalRoutes        = require("./routes/internal");
const { authMiddleware }         = require("./middleware/auth");
const { internalAuthMiddleware } = require("./middleware/internalAuth");

const app    = express();
const server = http.createServer(app);

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: "*", credentials: true }));
app.use(express.json({ limit: "2mb" }));

// Request logger (only in dev)
if (process.env.NODE_ENV !== "production") {
  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });
}

// ─── Socket.IO ────────────────────────────────────────────────────────────────
initSocket(server);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({
    status:  "ok",
    service: "gateway",
    uptime:  Math.floor(process.uptime()),
    mongo:   mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.use("/api/auth",       authRoutes);
app.use("/api/containers", authMiddleware, containerRoutes);
app.use("/api/incidents",  authMiddleware, incidentRoutes);
app.use("/api/internal",   internalAuthMiddleware, internalRoutes);

// 404 handler
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

// Global error handler
app.use((err, _req, res, _next) => {
  logger.error("Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Startup ──────────────────────────────────────────────────────────────────
async function start() {
  // Validate env vars first
  await validateStartup();

  // Connect MongoDB
  try {
    await mongoose.connect(process.env.MONGO_URI);
    logger.success("MongoDB connected");
    await seedAdminUser();

    // Clean up any stale in-flight incidents from prior crashes/restarts
    const Incident = require("./models/Incident");
    const cleaned = await Incident.updateMany(
      { status: { $in: ["detecting", "diagnosing", "pending_approval", "executing", "verifying"] } },
      { $set: { status: "failed", outcome: "manual" } }
    );
    if (cleaned.modifiedCount > 0) {
      logger.info(`Cleaned up ${cleaned.modifiedCount} stale in-flight incident(s) from previous session`);
    }
  } catch (err) {
    logger.error("MongoDB connection failed:", err.message);
    process.exit(1);
  }

  // Start HTTP server
  const PORT = Number(process.env.GATEWAY_PORT) || 3000;
  server.listen(PORT, () => {
    logger.success(`Gateway running on http://localhost:${PORT}`);
    logger.info("Endpoints: /api/health  /api/auth  /api/containers  /api/incidents");

    // Start Docker watcher after a short delay (let other services settle)
    setTimeout(() => {
      const { startDockerWatcher } = require("./services/dockerWatcher");
      startDockerWatcher();
    }, 4000);
  });
}

async function seedAdminUser() {
  const User    = require("./models/User");
  const bcrypt  = require("bcryptjs");
  const email   = process.env.ADMIN_EMAIL   || "admin@autoops.local";
  const password = process.env.ADMIN_PASSWORD || "autoops123";

  const exists = await User.findOne({ email });
  if (!exists) {
    const hash = await bcrypt.hash(password, 10);
    await User.create({ email, passwordHash: hash, name: "SRE Admin" });
    logger.success(`Admin user seeded: ${email}`);
  }
}

// ─── Graceful shutdown ────────────────────────────────────────────────────────
process.on("SIGTERM", () => {
  logger.info("SIGTERM received — shutting down gracefully");
  server.close(() => {
    mongoose.disconnect();
    process.exit(0);
  });
});

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection:", reason);
});

start();
