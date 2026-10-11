const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema(
  {
    containerId: { type: String, required: true },
    containerName: { type: String, required: true },
    crashedAt: { type: Date, default: Date.now },
    exitCode: { type: Number },
    stderrLogs: { type: String, default: "" },
    rcaSummary: { type: String, default: "" },
    proposedFix: { type: String, default: "" },
    fixExplanation: { type: String, default: "" },
    riskLevel: { type: String, enum: ["LOW", "HIGH", "UNKNOWN"], default: "UNKNOWN" },
    confidence: { type: Number, default: null },
    status: {
      type: String,
      enum: ["detecting", "diagnosing", "pending_approval", "executing", "verifying", "healed", "failed", "rejected"],
      default: "detecting",
    },
    humanAction: { type: String, enum: ["auto", "approved", "rejected", "edited", null], default: null },
    approver: { type: String, default: null },
    approvalNonce: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    editedCommand: { type: String, default: null },
    outcome: { type: String, enum: ["healed", "failed", "manual", null], default: null },
    healedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    agentStates: [
      {
        state: String,
        message: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// Index for search/filter on history page
incidentSchema.index({ containerName: "text" });
incidentSchema.index({ status: 1, crashedAt: -1 });
incidentSchema.index({ crashedAt: -1 });

module.exports = mongoose.model("Incident", incidentSchema);
