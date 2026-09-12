import { useEffect, useRef, useState } from "react";
import { X, Brain, CheckCircle2, Circle, Loader2 } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";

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
    <div className="flex flex-col h-full bg-card border-l border-border shadow-xl animate-slide-in">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-primary" />
          <div>
            <div className="text-sm font-semibold tracking-tight text-foreground">Agent Reasoning</div>
            <div className="text-[11px] text-muted-foreground font-mono">{containerName}</div>
          </div>
        </div>
        <Button variant="ghost" size="iconSm" onClick={onClose} className="text-muted-foreground hover:text-foreground">
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* State stepper */}
      <div className="px-4 py-3.5 border-b border-border/80 flex-shrink-0 bg-secondary/15">
        <div className="space-y-2">
          {STATES.map((step) => {
            const s = stepStatus(step.key, currentState);
            return (
              <div key={step.key} className="flex items-center gap-2.5">
                <div className="flex-shrink-0">
                  {s === "done"    && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  {s === "active"  && <Loader2 className="w-4 h-4 text-primary animate-spin" />}
                  {s === "pending" && <Circle className="w-4 h-4 text-muted-foreground/30" />}
                </div>
                <span className={`text-xs transition-colors ${
                  s === "active"  ? "text-foreground font-semibold" :
                  s === "done"    ? "text-muted-foreground" :
                                    "text-muted-foreground/40"
                }`}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        {stateMessage && (
          <div className="mt-2.5 p-2 bg-secondary/50 rounded-md text-[11px] text-foreground/80 leading-relaxed border border-border/60">
            {stateMessage}
          </div>
        )}
      </div>

      {/* Live reasoning stream */}
      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="px-4 pt-2.5 pb-1 flex-shrink-0">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            AI Thought Stream
          </span>
        </div>
        <div
          ref={textRef}
          className="flex-1 overflow-y-auto px-4 pb-4 font-mono text-xs leading-relaxed"
        >
          {reasoningText ? (
            <pre className="text-foreground/80 whitespace-pre-wrap">
              {reasoningText}
              {!isDone && !isError && (
                <span className="inline-block w-1.5 h-3.5 bg-primary animate-pulse ml-0.5 align-middle" />
              )}
            </pre>
          ) : (
            <div className="flex items-center gap-2 text-muted-foreground mt-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Awaiting model output...
            </div>
          )}
        </div>
      </div>

      {/* Footer status */}
      {(isDone || isError) && (
        <div className={`px-4 py-3 border-t border-border text-xs font-semibold flex-shrink-0 ${
          isDone ? "text-emerald-400 bg-emerald-500/10" : "text-rose-400 bg-rose-500/10"
        }`}>
          {isDone ? "✅ Remediation verified healthy" : "❌ Remediation failed"}
        </div>
      )}
    </div>
  );
}
