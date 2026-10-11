/**
 * /api/internal — called only by ai-service (no JWT required).
 * These routes bridge the AI pipeline back to the dashboard via Socket.IO.
 */
const router   = require("express").Router();
const Incident = require("../models/Incident");
const { emit } = require("../socket/socketServer");
const logger   = require("../utils/logger");

const mongoose = require("mongoose");

function isRealId(id) {
  return id && mongoose.Types.ObjectId.isValid(id);
}

// POST /api/internal/agent-update
// Called every time LangGraph moves to a new state or emits a reasoning chunk
router.post("/agent-update", async (req, res) => {
  const body = req.body;
  const { incidentId, state, message, chunk } = body;
  try {
    // Handle confidence score update
    if (isRealId(incidentId) && body.confidence !== undefined) {
      await Incident.findByIdAndUpdate(incidentId, { confidence: body.confidence });
      emit("agent:confidence", { incidentId, confidence: body.confidence });
    }
    if (incidentId && state) {
      if (isRealId(incidentId)) {
        await Incident.findByIdAndUpdate(incidentId, {
          $push: { agentStates: { state, message, timestamp: new Date() } },
          status: mapStateToStatus(state),
        });
      }
      emit("agent:state", { incidentId, state, message, timestamp: new Date() });
    }
    if (incidentId && chunk) {
      // Raw LLM streaming chunk — don't persist, just broadcast
      emit("agent:reasoning", { incidentId, chunk });
    }
    res.json({ ok: true });
  } catch (err) {
    logger.error("agent-update error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/internal/approval-required
// Called when the AI has a HIGH-risk fix and needs SRE sign-off
router.post("/approval-required", async (req, res) => {
  const { incidentId, command, explanation, riskLevel, nonce, expiresAt } = req.body;
  const calculatedExpiresAt = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 300000);
  try {
    let containerName = "container";
    if (isRealId(incidentId)) {
      const updated = await Incident.findByIdAndUpdate(
        incidentId,
        {
          proposedFix:    command,
          fixExplanation: explanation,
          riskLevel,
          status:         "pending_approval",
          approvalNonce:  nonce || null,
          expiresAt:      calculatedExpiresAt,
        },
        { new: true }
      );
      if (updated) containerName = updated.containerName;
    }
    emit("incident:approval_required", {
      incidentId,
      containerName,
      command,
      explanation,
      riskLevel,
      nonce,
      expiresAt: calculatedExpiresAt.toISOString(),
    });
    logger.info(`Approval required for incident ${incidentId} — risk: ${riskLevel} — expires at ${calculatedExpiresAt.toISOString()}`);
    res.json({ ok: true });
  } catch (err) {
    logger.error("approval-required error:", err.message);
    res.status(500).json({ error: "Failed to process approval request" });
  }
});

// POST /api/internal/rca-ready
// Called once root cause analysis is complete
router.post("/rca-ready", async (req, res) => {
  const { incidentId, rcaSummary } = req.body;
  try {
    if (isRealId(incidentId)) {
      await Incident.findByIdAndUpdate(incidentId, { rcaSummary });
    }
    emit("agent:rca", { incidentId, rcaSummary });
    res.json({ ok: true });
  } catch (err) {
    logger.error("rca-ready error:", err.message);
    res.status(500).json({ error: "Failed to process RCA update" });
  }
});

// POST /api/internal/incident-healed
router.post("/incident-healed", async (req, res) => {
  const { incidentId } = req.body;
  try {
    if (!isRealId(incidentId)) {
      return res.status(400).json({ error: "Invalid incident ID" });
    }

    const incident = await Incident.findById(incidentId);
    if (!incident) return res.status(404).json({ error: "Incident not found" });

    // Terminal state protection: never overwrite rejected
    if (incident.status === "rejected") {
      logger.info(`Incident ${incidentId} is already rejected; ignoring healed callback`);
      return res.json({ ok: true, status: "rejected" });
    }

    const healedAt   = new Date();
    const durationMs = healedAt - incident.crashedAt;

    await Incident.findByIdAndUpdate(incidentId, {
      status:    "healed",
      outcome:   "healed",
      healedAt,
      durationMs,
    });

    emit("incident:healed", {
      incidentId,
      containerName: incident.containerName,
      durationMs,
      healedAt,
    });

    logger.success(`Incident ${incidentId} healed in ${(durationMs / 1000).toFixed(1)}s`);
    res.json({ ok: true });
  } catch (err) {
    logger.error("incident-healed error:", err.message);
    res.status(500).json({ error: "Failed to process healed notification" });
  }
});

// POST /api/internal/incident-failed
router.post("/incident-failed", async (req, res) => {
  const { incidentId, reason } = req.body;
  try {
    if (isRealId(incidentId)) {
      const incident = await Incident.findById(incidentId);
      if (incident && incident.status === "rejected") {
        logger.info(`Incident ${incidentId} is rejected; ignoring failed callback`);
        return res.json({ ok: true, status: "rejected" });
      }

      await Incident.findByIdAndUpdate(incidentId, {
        status:  "failed",
        outcome: "failed",
      });
    }
    emit("incident:failed", { incidentId, reason });
    logger.warn(`Incident ${incidentId} failed: ${reason}`);
    res.json({ ok: true });
  } catch (err) {
    logger.error("incident-failed error:", err.message);
    res.status(500).json({ error: "Failed to process failure notification" });
  }
});

// ─── Helper ───────────────────────────────────────────────────────────────────
function mapStateToStatus(state) {
  return {
    IDLE:                  "detecting",
    INGESTING:             "detecting",
    RETRIEVING_CONTEXT:    "diagnosing",
    INVESTIGATING:         "diagnosing",
    FORMULATING_FIX:       "diagnosing",
    EXECUTING_REMEDIATION: "executing",
    VERIFYING_HEALTH:      "verifying",
    REPORTING_SUCCESS:     "healed",
    ERROR_HANDLING:        "failed",
  }[state] || "diagnosing";
}

module.exports = router;
