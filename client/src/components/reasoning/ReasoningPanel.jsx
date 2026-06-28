import { useEffect, useRef, useState } from "react";
import { X, Brain, CheckCircle, Circle, Loader2 } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";

const STATES = [
  { key: "INGESTING",          label: "Ingesting logs" },
  { key: "RETRIEVING_CONTEXT", label: "Searching knowledge base" },
  { key: "INVESTIGATING",      label: "Diagnosing root cause" },
  { key: "FORMULATING_FIX",    label: "Formulating fix" },
  { key: "EXECUTING_REMEDIATION", label: "Executing remediation" },
  { key: "VERIFYING_HEALTH",   label: "Verifying health" },
  { key: "REPORTING_SUCCESS",  label: "Reporting success" },
];

const STATE_ORDER = STATES.map((s) => s.key);

function stepStatus(stepKey, currentState) {
  const stepIdx    = STATE_ORDER.indexOf(stepKey);
  const currentIdx = STATE_ORDER.indexOf(currentState);
  if (currentState === "REPORTING_SUCCESS") return "done";
  if (currentState === "ERROR_HANDLING")    return stepIdx <= currentIdx ? "done" : "pending";
  if (stepIdx < currentIdx)  return "done";
  if (stepIdx === currentIdx) return "active";
  return "pending";
}

export function ReasoningPanel({ incidentId, containerName, onClose }) {
  const [currentState, setCurrentState]   = useState("INGESTING");
  const [stateMessage, setStateMessage]   = useState("");
  const [reasoningText, setReasoningText] = useState("");
  const [isDone, setIsDone]               = useState(false);
  const [isError, setIsError]             = useState(false);
  const textRef = useRef(null);

  useSocket({
    "agent:state": (data) => {
      if (data.incidentId !== incidentId) return;
      setCurrentState(data.state);
      setStateMessage(data.message || "");
      if (data.state === "REPORTING_SUCCESS") setIsDone(true);
      if (data.state === "ERROR_HANDLING")    setIsError(true);
    },
    "agent:reasoning": (data) => {
      if (data.incidentId !== incidentId) return;
      setReasoningText((prev) => prev + data.chunk);
    },
  });

  // Auto-scroll reasoning text
  useEffect(() => {
    if (textRef.current) {
      textRef.current.scrollTop = textRef.current.scrollHeight;
    }
  }, [reasoningText]);

  return (
    <div className="flex flex-col h-full bg-surface-100 border-l border-white/[0.06] animate-slide-in">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/[0.06] flex-shrink-0">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-brand-400" />
          <div>
            <div className="text-sm font-medium text-white">Agent Reasoning</div>
            <div className="text-[11px] text-white/40">{containerName}</div>
          </div>
        </div>
        <button onClick={onClose} className="text-white/30 hover:text-white/60 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* State stepper */}
      <div className="px-4 py-4 border-b border-white/[0.06] flex-shrink-0">
        <div className="space-y-2">
          {STATES.map((step) => {
            const s = stepStatus(step.key, currentState);
            return (
              <div key={step.key} className="flex items-center gap-2.5">
                <div className="flex-shrink-0">
                  {s === "done"    && <CheckCircle className="w-4 h-4 text-green-400" />}
                  {s === "active"  && <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />}
                  {s === "pending" && <Circle className="w-4 h-4 text-white/15" />}
                </div>
                <span className={`text-xs transition-colors ${
                  s === "active"  ? "text-white font-medium" :
                  s === "done"    ? "text-white/50" :
                                    "text-white/20"
                }`}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Current message */}
        {stateMessage && (
          <div className="mt-3 px-2.5 py-2 bg-white/[0.04] rounded-lg text-[11px] text-white/50 leading-relaxed">
            {stateMessage}
          </div>
        )}
      </div>

      {/* Live reasoning stream */}
      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="px-4 pt-3 pb-1 flex-shrink-0">
          <span className="text-[10px] font-medium text-white/30 uppercase tracking-widest">
            AI Thinking
          </span>
        </div>
        <div
          ref={textRef}
          className="flex-1 overflow-y-auto px-4 pb-4"
        >
          {reasoningText ? (
            <pre className="text-[12px] text-white/60 font-mono whitespace-pre-wrap leading-relaxed">
              {reasoningText}
              {!isDone && !isError && (
                <span className="inline-block w-1.5 h-3.5 bg-brand-400 animate-pulse ml-0.5 align-middle" />
              )}
            </pre>
          ) : (
            <div className="flex items-center gap-2 text-[12px] text-white/25 mt-2">
              <Loader2 className="w-3 h-3 animate-spin" />
              Waiting for AI response...
            </div>
          )}
        </div>
      </div>

      {/* Footer status */}
      {(isDone || isError) && (
        <div className={`px-4 py-3 border-t border-white/[0.06] text-xs font-medium flex-shrink-0 ${
          isDone  ? "text-green-400" : "text-red-400"
        }`}>
          {isDone  ? "✅ Container healed successfully" : "❌ Healing failed — check incident details"}
        </div>
      )}
    </div>
  );
}
