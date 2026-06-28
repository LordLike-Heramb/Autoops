import { useEffect, useState } from "react";
import { CheckCircle, Circle, Loader2, AlertCircle } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";

// The 6 steps shown to the evaluator in plain English
const STEPS = [
  {
    key:     "INGESTING",
    label:   "Crash Detected",
    detail:  "AutoOps noticed the container stopped unexpectedly",
    icon:    "🔴",
  },
  {
    key:     "RETRIEVING_CONTEXT",
    label:   "Searching Knowledge Base",
    detail:  "Looking up similar crashes from past incidents and playbooks",
    icon:    "🔍",
  },
  {
    key:     "INVESTIGATING",
    label:   "AI Diagnosing Root Cause",
    detail:  "Reading the error logs to understand exactly why it crashed",
    icon:    "🧠",
  },
  {
    key:     "FORMULATING_FIX",
    label:   "Deciding the Fix",
    detail:  "Choosing the safest command to bring the container back",
    icon:    "⚙️",
  },
  {
    key:     "EXECUTING_REMEDIATION",
    label:   "Applying the Fix",
    detail:  "Running the repair command on the crashed container",
    icon:    "🔧",
  },
  {
    key:     "VERIFYING_HEALTH",
    label:   "Checking Recovery",
    detail:  "Making sure the container is healthy and responding",
    icon:    "✅",
  },
];

const STATE_TO_STEP_INDEX = {
  INGESTING:             0,
  RETRIEVING_CONTEXT:    1,
  INVESTIGATING:         2,
  FORMULATING_FIX:       3,
  EXECUTING_REMEDIATION: 4,
  VERIFYING_HEALTH:      5,
  REPORTING_SUCCESS:     6, // all done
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
    <div className="card border-l-4 border-l-brand-500 p-5 animate-slide-in">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            {isDone
              ? <span className="text-green-400 text-lg">✅</span>
              : isFailed
              ? <span className="text-red-400 text-lg">❌</span>
              : <Loader2 className="w-5 h-5 text-brand-400 animate-spin" />
            }
            <span className="text-sm font-semibold text-white">
              {isDone ? "Container Healed!" : isFailed ? "Healing Failed" : "AutoOps is Fixing This..."}
            </span>
          </div>
          <div className="text-xs text-white/40 mt-1 ml-7">
            Container: <span className="text-white/60 font-mono">{containerName}</span>
            {" · "}Exit code: <span className="text-red-400 font-mono">{exitCode}</span>
            {healTime && <span className="text-green-400"> · Fixed in {healTime}s</span>}
          </div>
        </div>
        <button onClick={onClose} className="text-white/20 hover:text-white/50 text-lg leading-none">✕</button>
      </div>

      {/* Big progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-[11px] text-white/30 mb-1.5">
          <span>{isDone ? "Complete" : isFailed ? "Failed" : "In progress..."}</span>
          <span>{progressPct}%</span>
        </div>
        <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              isDone ? "bg-green-500" : isFailed ? "bg-red-500" : "bg-brand-500"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Step list */}
      <div className="space-y-1 mb-4">
        {STEPS.map((step, i) => {
          const done    = isDone ? true : i < currentStep;
          const active  = !isDone && i === currentStep;
          const pending = !isDone && i > currentStep;
          const failed  = isFailed && i === currentStep;

          return (
            <div key={step.key} className={`flex items-start gap-3 px-3 py-2 rounded-lg transition-all duration-300 ${
              active  ? "bg-brand-600/10 border border-brand-600/20" :
              done    ? "opacity-60" : "opacity-30"
            }`}>
              {/* Icon */}
              <div className="flex-shrink-0 mt-0.5">
                {failed
                  ? <AlertCircle className="w-4 h-4 text-red-400" />
                  : done
                  ? <CheckCircle className="w-4 h-4 text-green-400" />
                  : active
                  ? <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />
                  : <Circle className="w-4 h-4 text-white/20" />
                }
              </div>
              {/* Text */}
              <div className="flex-1 min-w-0">
                <div className={`text-xs font-medium ${
                  active ? "text-white" : done ? "text-white/60" : "text-white/30"
                }`}>
                  {step.icon} {step.label}
                </div>
                {(active || done) && (
                  <div className="text-[11px] text-white/35 mt-0.5 leading-snug">
                    {active ? (currentMessage || step.detail) : step.detail}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* AI Root Cause — shown in plain English once available */}
      {rcaSummary && (
        <div className="mt-3 p-3 bg-white/[0.03] border border-white/[0.06] rounded-lg">
          <div className="text-[11px] font-medium text-brand-400 mb-1">🧠 Why it crashed (AI diagnosis):</div>
          <p className="text-xs text-white/60 leading-relaxed">{rcaSummary}</p>
        </div>
      )}

      {/* Failed reason */}
      {isFailed && failReason && (
        <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
          <div className="text-[11px] font-medium text-red-400 mb-1">❌ What went wrong:</div>
          <p className="text-xs text-red-300/70 leading-relaxed">{failReason}</p>
        </div>
      )}

      {/* Success message */}
      {isDone && (
        <div className="mt-3 p-3 bg-green-500/10 border border-green-500/20 rounded-lg text-xs text-green-300 leading-relaxed">
          ✅ <strong>Container is back online.</strong> AutoOps detected the crash, identified the root cause, and applied the fix automatically{healTime ? ` in ${healTime} seconds` : ""}.
        </div>
      )}
    </div>
  );
}
