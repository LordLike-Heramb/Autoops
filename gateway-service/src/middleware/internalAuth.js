function internalAuthMiddleware(req, res, next) {
  const secret = process.env.INTERNAL_SERVICE_KEY;
  const provided = req.headers["x-internal-service-key"];

  if (!secret) {
    return res.status(500).json({ error: "INTERNAL_SERVICE_KEY is not configured on gateway" });
  }

  if (!provided || provided !== secret) {
    return res.status(401).json({ error: "Unauthorized: Invalid or missing internal service key" });
  }

  next();
}

module.exports = { internalAuthMiddleware };
