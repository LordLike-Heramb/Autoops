import { useState, useEffect } from "react";
import { AlertTriangle, Terminal, CheckCircle, X, Edit3, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { toast } from "../ui";

const COUNTDOWN_SECONDS = 60;

export function ApproveModal({ incident, onClose }) {
  const { incidentId, containerName, command, explanation, riskLevel } = incident;

  const [editMode,    setEditMode]    = useState(false);
  const [editedCmd,   setEditedCmd]   = useState(command);
  const [loading,     setLoading]     = useState(null); // "approve" | "reject"
  const [countdown,   setCountdown]   = useState(COUNTDOWN_SECONDS);

  // Countdown timer
  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function handleApprove() {
    setLoading("approve");
    try {
      await api.post(`/api/incidents/${incidentId}/approve`, {
        command: editMode ? editedCmd : undefined,
      });
      toast(`Approved fix for ${containerName}`, "success");
      onClose();
    } catch (e) {
      toast("Failed to approve — check gateway logs", "error");
      setLoading(null);
    }
  }

  async function handleReject() {
    setLoading("reject");
    try {
      await api.post(`/api/incidents/${incidentId}/reject`);
      toast(`Fix rejected for ${containerName}`, "warning");
      onClose();
    } catch (e) {
      toast("Failed to reject — check gateway logs", "error");
      setLoading(null);
    }
  }

  const countdownPct = (countdown / COUNTDOWN_SECONDS) * 100;

  return (
    // Backdrop
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg bg-surface-50 border border-orange-500/30 rounded-2xl shadow-2xl animate-slide-in overflow-hidden">

        {/* Countdown bar */}
        <div className="h-0.5 bg-white/10">
          <div
            className={`h-full transition-all duration-1000 ${countdown > 20 ? "bg-orange-400" : "bg-red-400"}`}
            style={{ width: `${countdownPct}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between p-5 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-500/15 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Approval Required</div>
              <div className="text-xs text-white/40 mt-0.5">
                {containerName} · Risk: <span className="text-orange-400 font-medium">{riskLevel}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-sm font-mono font-bold ${countdown <= 20 ? "text-red-400" : "text-white/40"}`}>
              {countdown}s
            </span>
            <button onClick={onClose} className="text-white/30 hover:text-white/60">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 pb-5 space-y-4">

          {/* Proposed command */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-medium text-white/40 uppercase tracking-wider">
                Proposed Command
              </label>
              {!editMode && (
                <button
                  onClick={() => setEditMode(true)}
                  className="flex items-center gap-1 text-[11px] text-brand-400 hover:text-brand-300 transition-colors"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>

            {editMode ? (
              <div className="space-y-1.5">
                <input
                  value={editedCmd}
                  onChange={(e) => setEditedCmd(e.target.value)}
                  className="w-full px-3 py-2.5 bg-black/40 border border-brand-500/40 rounded-lg text-sm text-white font-mono focus:outline-none focus:border-brand-400"
                  autoFocus
                />
                <button
                  onClick={() => setEditMode(false)}
                  className="text-[11px] text-white/40 hover:text-white/60"
                >
                  ✓ Done editing
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-2.5 bg-black/40 border border-white/[0.08] rounded-lg">
                <Terminal className="w-3.5 h-3.5 text-brand-400 flex-shrink-0" />
                <code className="text-sm text-white font-mono">{editedCmd}</code>
              </div>
            )}
          </div>

          {/* AI Explanation */}
          <div>
            <label className="text-[11px] font-medium text-white/40 uppercase tracking-wider block mb-1.5">
              Why this fix?
            </label>
            <p className="text-sm text-white/60 leading-relaxed bg-white/[0.03] rounded-lg px-3 py-2.5 border border-white/[0.05]">
              {explanation}
            </p>
          </div>

          {/* Warning */}
          <div className="flex items-start gap-2.5 px-3 py-2.5 bg-orange-500/10 border border-orange-500/20 rounded-lg">
            <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-orange-300/80 leading-relaxed">
              This command will modify the running state of <strong className="text-orange-300">{containerName}</strong>.
              Review carefully before approving. You can edit the command above if needed.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-1">
            <button
              onClick={handleReject}
              disabled={!!loading}
              className="flex-1 btn-secondary flex items-center justify-center gap-2 py-2.5"
            >
              {loading === "reject" ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
              Reject
            </button>
            <button
              onClick={handleApprove}
              disabled={!!loading || countdown === 0}
              className="flex-2 flex-1 btn-success flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
            >
              {loading === "approve"
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <CheckCircle className="w-4 h-4" />}
              {editMode ? "Approve Edited Command" : "Approve & Execute"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
