const logger = require("./logger");

const REQUIRED_ENV = [
  "JWT_SECRET",
  "MONGO_URI",
  "AI_SERVICE_URL",
];

async function validateStartup() {
  let ok = true;

  // ─── Check required env vars ────────────────────────────────────────────────
  for (const key of REQUIRED_ENV) {
    if (!process.env[key]) {
      logger.error(`Missing required env var: ${key}`);
      ok = false;
    }
  }

  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 16) {
    logger.warn("JWT_SECRET is very short — use at least 32 characters for production");
  }

  if (!ok) {
    logger.error("Startup validation failed — fix the above issues then restart");
    process.exit(1);
  }

  logger.success("Environment variables OK");
}

module.exports = { validateStartup };
