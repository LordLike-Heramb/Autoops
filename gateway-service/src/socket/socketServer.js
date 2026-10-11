const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const logger = require("../utils/logger");

let io;

function initSocket(server) {
  io = new Server(server, {
    cors:              { origin: "*", methods: ["GET", "POST"] },
    pingTimeout:       60000,
    pingInterval:      25000,
    transports:        ["websocket", "polling"],
  });

  // Socket authentication middleware
  io.use((socket, next) => {
    const rawToken =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization || "").replace(/^Bearer\s+/, "");

    if (!rawToken) {
      return next(new Error("Authentication required: token missing"));
    }

    try {
      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      socket.user = decoded;
      return next();
    } catch (err) {
      return next(new Error("Authentication failed: invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    // Send current container state immediately on connect
    try {
      const { getContainerStats } = require("../services/dockerWatcher");
      const stats = getContainerStats();
      if (stats.length > 0) {
        socket.emit("container:update", stats);
      }
    } catch (_) { /* watcher not started yet */ }

    socket.on("disconnect", (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (${reason})`);
    });

    socket.on("error", (err) => {
      logger.error(`Socket error ${socket.id}:`, err.message);
    });
  });

  logger.success("Socket.IO initialized");
}

function getIO() {
  if (!io) throw new Error("Socket.IO not initialized — call initSocket first");
  return io;
}

/** Broadcast an event to ALL connected dashboard clients */
function emit(event, data) {
  if (io) {
    io.emit(event, data);
    logger.debug(`Socket emit: ${event}`);
  }
}

module.exports = { initSocket, getIO, emit };
