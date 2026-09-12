const router = require("express").Router();
const Incident = require("../models/Incident");
const axios = require("axios");

// GET /api/incidents — paginated + searchable + filterable
router.get("/", async (req, res) => {
  const { page = 1, limit = 20, search, status } = req.query;
  const query = {};
  if (search) query.$text = { $search: search };
  if (status) query.status = status;

  try {
    const [incidents, total] = await Promise.all([
      Incident.find(query)
        .sort({ crashedAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit))
        .lean(),
      Incident.countDocuments(query),
    ]);
    res.json({ incidents, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch incidents" });
  }
});

const mongoose = require("mongoose");

// GET /api/incidents/:id
router.get("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: "Incident not found" });
  }
  try {
    const incident = await Incident.findById(req.params.id).lean();
    if (!incident) return res.status(404).json({ error: "Incident not found" });
    res.json(incident);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch incident" });
  }
});

// POST /api/incidents/:id/approve
router.post("/:id/approve", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: "Incident not found" });
  }
  const { command } = req.body; // optional — SRE may have edited the command
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ error: "Incident not found" });

    incident.humanAction = command ? "edited" : "approved";
    if (command) incident.editedCommand = command;
    incident.status = "executing";
    await incident.save();

    // Notify AI service to proceed with execution
    await axios.post(`${process.env.AI_SERVICE_URL}/api/ai/approve/${req.params.id}`, {
      command: command || incident.proposedFix,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error("Approve error:", err);
    res.status(500).json({ error: "Failed to approve incident" });
  }
});

// POST /api/incidents/:id/reject
router.post("/:id/reject", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: "Incident not found" });
  }
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ error: "Incident not found" });

    incident.humanAction = "rejected";
    incident.status = "rejected";
    incident.outcome = "manual";
    await incident.save();

    // Notify AI service to abort
    await axios.post(`${process.env.AI_SERVICE_URL}/api/ai/reject/${req.params.id}`);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to reject incident" });
  }
});

module.exports = router;
