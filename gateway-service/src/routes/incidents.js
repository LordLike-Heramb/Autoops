const router = require("express").Router();
const Incident = require("../models/Incident");
const axios = require("axios");

const ALLOWED_STATUSES = [
  "detecting",
  "diagnosing",
  "pending_approval",
  "executing",
  "verifying",
  "healed",
  "failed",
  "rejected",
];

// GET /api/incidents — paginated + searchable + filterable
router.get("/", async (req, res) => {
  const safePage = Math.max(1, parseInt(req.query.page, 10) || 1);
  const safeLimit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 20));
  const { search, status } = req.query;

  const query = {};
  if (search && typeof search === "string") {
    query.$text = { $search: search.trim() };
  }
  if (status && ALLOWED_STATUSES.includes(status)) {
    query.status = status;
  }

  try {
    const [incidents, total] = await Promise.all([
      Incident.find(query)
        .select("-stderrLogs -agentStates")
        .sort({ crashedAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      Incident.countDocuments(query),
    ]);
    res.json({
      incidents,
      total,
      page: safePage,
      limit: safeLimit,
      pages: Math.ceil(total / safeLimit) || 1,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch incidents" });
  }
});

// GET /api/incidents/stats — aggregated fleet reliability metrics
router.get("/stats", async (req, res) => {
  try {
    const results = await Incident.aggregate([
      {
        $facet: {
          total: [{ $count: "count" }],
          outcomes: [
            {
              $group: {
                _id: "$outcome",
                count: { $sum: 1 },
              },
            },
          ],
          humanActions: [
            {
              $match: { humanAction: { $in: ["approved", "edited"] } },
            },
            { $count: "count" },
          ],
          active: [
            {
              $match: {
                status: {
                  $in: ["detecting", "diagnosing", "pending_approval", "executing", "verifying"],
                },
              },
            },
            { $count: "count" },
          ],
          avgHealTime: [
            {
              $match: { outcome: "healed", durationMs: { $gt: 0 } },
            },
            {
              $group: {
                _id: null,
                avgDurationMs: { $avg: "$durationMs" },
              },
            },
          ],
        },
      },
    ]);

    const facet = results[0] || {};
    const total = facet.total?.[0]?.count || 0;
    const healed = facet.outcomes?.find((o) => o._id === "healed")?.count || 0;
    const failed = facet.outcomes?.find((o) => o._id === "failed")?.count || 0;
    const manual = facet.humanActions?.[0]?.count || 0;
    const active = facet.active?.[0]?.count || 0;
    const avgMs = facet.avgHealTime?.[0]?.avgDurationMs;
    const avgHealTime = avgMs ? Math.round(avgMs / 1000) : null;

    res.json({
      total,
      healed,
      failed,
      manual,
      active,
      avgHealTime,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to aggregate incident statistics" });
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
  const approver = req.user?.email || req.user?.name || req.user?.userId || "SRE Admin";

  try {
    // Atomic status transition: only allow if status is pending_approval
    const incident = await Incident.findOneAndUpdate(
      { _id: req.params.id, status: "pending_approval" },
      {
        humanAction: command ? "edited" : "approved",
        editedCommand: command || null,
        status: "executing",
        approver,
      },
      { new: true }
    );

    if (!incident) {
      return res.status(409).json({ error: "Incident is not in pending_approval state or already processed" });
    }

    try {
      // Notify AI service to proceed with execution with nonce and internal key
      await axios.post(
        `${process.env.AI_SERVICE_URL}/api/ai/approve/${req.params.id}`,
        {
          command: command || incident.proposedFix,
          nonce: incident.approvalNonce,
        },
        {
          headers: { "x-internal-service-key": process.env.INTERNAL_SERVICE_KEY },
          timeout: 10000,
        }
      );
    } catch (aiErr) {
      if (aiErr.response?.status === 400) {
        // AI service rejected because no active approval session exists (expired or restarted)
        await Incident.findByIdAndUpdate(req.params.id, {
          status: "failed",
          outcome: "manual",
          humanAction: "timeout",
        });
        const detail = aiErr.response?.data?.detail || "Approval request expired or AI pipeline is no longer active";
        return res.status(400).json({ error: detail });
      }

      // Rollback status to pending_approval if AI service call fails so incident isn't permanently stuck
      await Incident.findByIdAndUpdate(req.params.id, {
        status: "pending_approval",
        humanAction: null,
      });
      console.error("AI service approve notification failed:", aiErr.message);
      return res.status(502).json({ error: "AI service unreachable or rejected approval command" });
    }

    res.json({ ok: true, approver, status: "executing" });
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
  const approver = req.user?.email || req.user?.name || req.user?.userId || "SRE Admin";

  try {
    // Atomic status transition: only allow if status is pending_approval
    const incident = await Incident.findOneAndUpdate(
      { _id: req.params.id, status: "pending_approval" },
      {
        humanAction: "rejected",
        status: "rejected",
        outcome: "manual",
        approver,
      },
      { new: true }
    );

    if (!incident) {
      return res.status(409).json({ error: "Incident is not in pending_approval state or already processed" });
    }

    try {
      // Notify AI service to abort with nonce and internal key
      await axios.post(
        `${process.env.AI_SERVICE_URL}/api/ai/reject/${req.params.id}`,
        { nonce: incident.approvalNonce },
        {
          headers: { "x-internal-service-key": process.env.INTERNAL_SERVICE_KEY },
          timeout: 10000,
        }
      );
    } catch (aiErr) {
      console.warn("AI service reject notification failed:", aiErr.message);
    }

    res.json({ ok: true, status: "rejected" });
  } catch (err) {
    res.status(500).json({ error: "Failed to reject incident" });
  }
});

module.exports = router;
