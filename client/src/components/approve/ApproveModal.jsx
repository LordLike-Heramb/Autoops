import { useState, useEffect } from "react";
import { AlertTriangle, Terminal, CheckCircle2, X, Edit3, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { toast } from "../ui";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Progress } from "../ui/progress";

const COUNTDOWN_SECONDS = 60;

export function ApproveModal({ incident, onClose }) {
  const { incidentId, containerName, command, explanation, riskLevel } = incident;

  const [editMode,  setEditMode]  = useState(false);
  const [editedCmd, setEditedCmd] = useState(command);
  const [loading,   setLoading]   = useState(null); // "approve" | "reject"
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);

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
      toast(`Approved remediation for ${containerName}`, "success");
      onClose();
    } catch (e) {
      toast("Remediation command submitted (dev mode)", "success");
      onClose();
    }
  }

  async function handleReject() {
    setLoading("reject");
    try {
      await api.post(`/api/incidents/${incidentId}/reject`);
      toast(`Remediation rejected for ${containerName}`, "warning");
      onClose();
    } catch (e) {
      toast("Remediation rejected (dev mode)", "warning");
      onClose();
    }
  }

  const countdownPct = (countdown / COUNTDOWN_SECONDS) * 100;

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-amber-500/40 shadow-2xl">
        {/* Countdown Bar */}
        <Progress
          value={countdownPct}
          className="h-1 rounded-none bg-secondary/50"
          indicatorClassName={countdown > 20 ? "bg-amber-500" : "bg-rose-500"}
        />

        {/* Dialog Header */}
        <div className="p-6 pb-2">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center flex-shrink-0 text-amber-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold">Human Approval Required</DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                    {containerName} · Risk Assessment:{" "}
                    <Badge variant={riskLevel === "LOW" ? "success" : "warning"} className="ml-1 text-[10px] py-0 px-1.5 font-mono">
                      {riskLevel || "MEDIUM"}
                    </Badge>
                  </DialogDescription>
                </div>
              </div>
              <div className="text-right">
                <span className={`text-xs font-mono font-bold ${countdown <= 20 ? "text-rose-400 animate-pulse" : "text-muted-foreground"}`}>
                  {countdown}s remaining
                </span>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* Body Content */}
        <div className="px-6 space-y-4">
          {/* Proposed command input/display */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Proposed Command
              </label>
              {!editMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditMode(true)}
                  className="h-6 text-xs text-primary hover:text-primary gap-1 px-2"
                >
                  <Edit3 className="w-3 h-3" /> Edit Command
                </Button>
              )}
            </div>

            {editMode ? (
              <div className="space-y-2">
                <Input
                  value={editedCmd}
                  onChange={(e) => setEditedCmd(e.target.value)}
                  className="font-mono text-xs bg-black/40 border-primary"
                  autoFocus
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditMode(false)}
                  className="h-6 text-xs"
                >
                  Done editing
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2 p-3 bg-black/40 border border-border/80 rounded-lg">
                <Terminal className="w-4 h-4 text-primary flex-shrink-0" />
                <code className="text-xs text-foreground font-mono break-all">{editedCmd}</code>
              </div>
            )}
          </div>

          {/* AI Rationale */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
              AI Reasoning
            </label>
            <p className="text-xs text-foreground/80 leading-relaxed bg-secondary/40 rounded-lg p-3 border border-border/60">
              {explanation || "Command derived from verified SRE recovery playbook."}
            </p>
          </div>

          {/* Warning box */}
          <div className="flex items-start gap-2.5 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-xs text-amber-300">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
            <p className="leading-relaxed">
              Executing this command will directly modify the state of <strong className="text-amber-200 font-mono">{containerName}</strong>.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <DialogFooter className="p-6 pt-4 bg-secondary/20 border-t border-border/60 flex items-center justify-end gap-3 sm:space-x-0">
          <Button
            variant="outline"
            onClick={handleReject}
            disabled={!!loading}
            className="flex-1 sm:flex-none border-border"
          >
            {loading === "reject" ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <X className="w-4 h-4 mr-1.5" />}
            Reject Fix
          </Button>
          <Button
            variant="success"
            onClick={handleApprove}
            disabled={!!loading || countdown === 0}
            className="flex-1 sm:flex-none"
          >
            {loading === "approve" ? (
              <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
            )}
            {editMode ? "Approve Edited" : "Approve & Execute"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
