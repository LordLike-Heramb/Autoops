const router = require("express").Router();
const { getContainerStats } = require("../services/dockerWatcher");

// GET /api/containers
router.get("/", async (req, res) => {
  try {
    const stats = getContainerStats();
    res.json(stats);
  } catch (err) {
    console.error("Error fetching containers:", err);
    res.status(500).json({ error: "Failed to fetch container list" });
  }
});

module.exports = router;
