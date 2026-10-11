const logger = require("./logger");

const REQUIRED_ENV = [
  "JWT_SECRET",
  "MONGO_URI",
  "AI_SERVICE_URL",
  "INTERNAL_SERVICE_KEY",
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

  const placeholderSecrets = [
    "your-secret-key",
    "secret",
    "jwt_secret",
    "changeme",
    "autoops-secret",
    "defaultsecret",
  ];

  if (process.env.JWT_SECRET) {
    if (process.env.JWT_SECRET.length < 32) {
      logger.error("JWT_SECRET is too short — must be at least 32 characters for security");
      ok = false;
    }
    if (placeholderSecrets.includes(process.env.JWT_SECRET.toLowerCase())) {
      logger.error("JWT_SECRET is set to an insecure placeholder value");
      ok = false;
    }
  }

  if (process.env.NODE_ENV === "production") {
    if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === "autoops123") {
      logger.error("In production, ADMIN_PASSWORD must be explicitly set and cannot be 'autoops123'");
      ok = false;
    }
  }

  if (!ok) {
    logger.error("Startup validation failed — fix the above issues then restart");
    process.exit(1);
  }

  logger.success("Environment variables OK");
}

module.exports = { validateStartup };
