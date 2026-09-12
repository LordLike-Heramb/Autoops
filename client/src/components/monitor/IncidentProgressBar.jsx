import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Loader2, AlertCircle, X } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";
import { Card } from "../ui/card";
import { Progress } from "../ui/progress";
import { Button } from "../ui/button";

const STEPS = [
  { key: "INGESTING",             label: "Crash Detected",            detail: "AutoOps detected unexpected container shutdown", icon: "🔴" },
  { key: "RETRIEVING_CONTEXT",    label: "Searching Playbooks",       detail: "Retrieving relevant SRE runbooks from ChromaDB",  icon: "🔍" },
  { key: "INVESTIGATING",         label: "Root Cause Diagnosis",      detail: "Analyzing stderr stack trace with local LLM",     icon: "🧠" },
  { key: "FORMULATING_FIX",       label: "Remediation Strategy",      detail: "Generating safe remediation command",            icon: "⚙️" },
  { key: "EXECUTING_REMEDIATION", label: "Applying Fix",              detail: "Running remediation via Docker SDK",             icon: "🔧" },
  { key: "VERIFYING_HEALTH",      label: "Health Verification",       detail: "Confirming service recovery",                     icon: "✅" },
];

const STATE_TO_STEP_INDEX = {
  INGESTING:             0,
  RETRIEVING_CONTEXT:    1,
  INVESTIGATING:         2,
  FORMULATING_FIX:       3,
  EXECUTING_REMEDIATION: 4,
  VERIFYING_HEALTH:      5,
  REPORTING_SUCCESS:     6,
  ERROR_HANDLING:        -1,
};

export function IncidentProgressBar({ incidentId, containerName, exitCode, onClose }) {
  const [currentStep, setCurrentStep]     = useState(0);
  const [currentMessage, setCurrentMessage] = useState("AutoOps is starting diagnosis...");
  const [rcaSummary, setRcaSummary]       = useState("");
  const [isDone, setIsDone]               = useState(false);
  const [isFailed, setIsFailed]           = useState(false);
  const [failReason, setFailReason]       = useState("");
  const [healTime, setHealTime]           = useState(null);

  useSocket({
    "agent:state": (data) => {
      if (data.incidentId !== incidentId) return;
      const idx = STATE_TO_STEP_INDEX[data.state];
      if (idx === -1) {
        setIsFailed(true);
        setFailReason(data.message || "Healing failed");
        return;
      }
      if (idx === 6) {
        setIsDone(true);
        setCurrentStep(6);
        return;
      }
      if (idx !== undefined) {
        setCurrentStep(idx);
        setCurrentMessage(data.message || STEPS[idx]?.detail || "");
      }
    },
    "agent:rca": (data) => {
      if (data.incidentId !== incidentId) return;
      setRcaSummary(data.rcaSummary);
    },
    "incident:healed": (data) => {
      if (data.incidentId !== incidentId) return;
      setIsDone(true);
      setCurrentStep(6);
      if (data.durationMs) setHealTime((data.durationMs / 1000).toFixed(1));
    },
    "incident:failed": (data) => {
      if (data.incidentId !== incidentId) return;
      setIsFailed(true);
      setFailReason(data.reason || "Unknown error");
    },
  });

  const progressPct = isDone ? 100 : Math.round((currentStep / STEPS.length) * 100);

  return (
    <Card className="border-l-4 border-l-primary p-5 shadow-lg bg-card/95 backdrop-blur-xs animate-slide-in">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            {isDone ? (
              <span className="text-emerald-400 text-lg">✅</span>
            ) : isFailed ? (
              <span className="text-rose-400 text-lg">❌</span>
            ) : (
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            )}
            <span className="text-sm font-semibold tracking-tight text-foreground">
              {isDone ? "Container Healed!" : isFailed ? "Healing Failed" : "Autonomous Remediation"}
            </span>
          </div>
          <div className="text-xs text-muted-foreground mt-1 ml-7 flex items-center gap-2">
            <span>Container: <code className="text-foreground font-mono">{containerName}</code></span>
            <span>·</span>
            <span>Exit code: <code className="text-rose-400 font-mono">{exitCode}</code></span>
            {healTime && <span className="text-emerald-400 font-mono">· Healed in {healTime}s</span>}
          </div>
        </div>
        <Button variant="ghost" size="iconSm" onClick={onClose} className="text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Progress bar */}
      <div className="mb-4 space-y-1.5">
        <div className="flex justify-between text-xs font-mono text-muted-foreground">
          <span>{isDone ? "Complete" : isFailed ? "Failed" : "Remediating..."}</span>
          <span>{progressPct}%</span>
        </div>
        <Progress
          value={progressPct}
          indicatorClassName={isDone ? "bg-emerald-500" : isFailed ? "bg-rose-500" : "bg-primary"}
        />
      </div>

      {/* Step list */}
      <div className="space-y-1.5 mb-3">
        {STEPS.map((step, i) => {
          const done    = isDone ? true : i < currentStep;
          const active  = !isDone && i === currentStep;
          const pending = !isDone && i > currentStep;
          const failed  = isFailed && i === currentStep;

          return (
            <div
              key={step.key}
              className={`flex items-start gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
                active
                  ? "bg-primary/10 border border-primary/20"
                  : done
                  ? "opacity-75 bg-secondary/20"
                  : "opacity-40"
              }`}
            >
              <div className="flex-shrink-0 mt-0.5">
                {failed ? (
                  <AlertCircle className="w-4 h-4 text-rose-400" />
                ) : done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : active ? (
                  <Loader2 className="w-4 h-4 text-primary animate-spin" />
                ) : (
                  <Circle className="w-4 h-4 text-muted-foreground/40" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className={`text-xs font-medium ${active ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
                  {step.icon} {step.label}
                </div>
                {(active || done) && (
                  <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                    {active ? (currentMessage || step.detail) : step.detail}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* AI RCA Box */}
      {rcaSummary && (
        <div className="mt-3 p-3 bg-secondary/40 border border-border/80 rounded-lg">
          <div className="text-[11px] font-semibold text-primary uppercase tracking-wider mb-1">
            🧠 AI Diagnosis
          </div>
          <p className="text-xs text-foreground/90 leading-relaxed">{rcaSummary}</p>
        </div>
      )}

      {/* Failure reason */}
      {isFailed && failReason && (
        <div className="mt-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg">
          <div className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider mb-1">
            ❌ Root Problem
          </div>
          <p className="text-xs text-rose-300 leading-relaxed">{failReason}</p>
        </div>
      )}

      {/* Success Banner */}
      {isDone && (
        <div className="mt-3 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs text-emerald-300 leading-relaxed">
          ✅ <strong>Container is healthy.</strong> AutoOps completed the diagnostic pipeline and executed the safe fix command.
        </div>
      )}
    </Card>
  );
}
