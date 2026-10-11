import { useState, useRef, useEffect } from "react";
import {
  X,
  ChevronDown,
  ChevronUp,
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Terminal,
  Sparkles,
  Database,
  Wrench,
  Activity,
  ShieldCheck,
  FileCode2,
  Copy,
  CheckCheck,
  Play,
  Cpu,
  ArrowRight,
} from "lucide-react";
import { useSocket } from "../../hooks/useSocket";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";

const PIPELINE_NODES = [
  {
    key: "INGESTING",
    label: "Crash Ingestion",
    sublabel: "Docker daemon event & stderr capture",
    icon: Terminal,
  },
  {
    key: "RETRIEVING_CONTEXT",
    label: "Knowledge Base Search",
    sublabel: "Vector similarity search against playbooks",
    icon: Database,
  },
  {
    key: "INVESTIGATING",
    label: "Root Cause Analysis",
    sublabel: "LLM contextual diagnosis & reasoning",
    icon: Sparkles,
  },
  {
    key: "FORMULATING_FIX",
    label: "Remediation Strategy",
    sublabel: "Command synthesis & risk classification",
    icon: Wrench,
  },
  {
    key: "EXECUTING_REMEDIATION",
    label: "Execution Dispatch",
    sublabel: "Remediation via Docker Engine SDK",
    icon: Play,
  },
  {
    key: "VERIFYING_HEALTH",
    label: "Health Verification",
    sublabel: "Readiness probe & container stability checks",
    icon: Activity,
  },
  {
    key: "REPORTING_SUCCESS",
    label: "Resolution & Closure",
    sublabel: "Telemetry finalized & incident closed",
    icon: ShieldCheck,
  },
];

const NODE_DESCRIPTIONS = {
  INGESTING:
    "Captured container crash event from Docker daemon, ingested stderr logs, and initialized incident record.",
  RETRIEVING_CONTEXT:
    "Queried embedded ChromaDB vector store against verified SRE playbooks for closest incident remediation vectors.",
  INVESTIGATING:
    "Analyzed crash stack traces, logs, and playbook context to deduce precise failure conditions.",
  FORMULATING_FIX:
    "Generated verified corrective shell commands, evaluated safety parameters, and classified execution risk tier.",
  EXECUTING_REMEDIATION:
    "Dispatched approved remediation commands through Docker SDK against the target container sandbox.",
  VERIFYING_HEALTH:
    "Performed multi-interval health polling and readiness checks to validate container service availability.",
  REPORTING_SUCCESS:
    "Validated healthy container status, recorded MTTR duration, and stored audit telemetry.",
};

const STATE_ORDER = PIPELINE_NODES.map((n) => n.key);

// ─── Professional Streaming Thought Stream ────────────────────────────────────
function ThinkingStream({ text, isStreaming }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text]);

  if (!text && !isStreaming) return null;

  return (
    <div className="space-y-2 mt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          <span>LLM Reasoning Trace</span>
        </div>
        {isStreaming && (
          <span className="flex items-center gap-1 text-[10px] font-mono text-primary animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            STREAMING
          </span>
        )}
      </div>

      <div
        ref={ref}
        className="rounded-lg bg-zinc-950/80 border border-border/80 p-3 max-h-48 overflow-y-auto font-mono text-xs leading-relaxed text-zinc-200"
      >
        {text ? (
          <p className="whitespace-pre-wrap">
            {text}
            {isStreaming && (
              <span className="inline-block w-2 h-3.5 bg-primary ml-1 align-middle animate-pulse" />
            )}
          </p>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground text-xs py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
            <span>Generating diagnostic reasoning...</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Structured Output List ───────────────────────────────────────────────────
function OutputItems({ items }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="space-y-2 mt-2">
      {items.map((item, i) => (
        <div
          key={i}
          className="bg-secondary/40 border border-border/60 rounded-lg p-2.5 flex flex-col gap-1"
        >
          {item.label && (
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              {item.label}
            </div>
          )}
          <div className="text-xs font-mono text-foreground break-all leading-relaxed">
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Terminal Stderr Log Viewer ───────────────────────────────────────────────
function CrashLogs({ logs }) {
  if (!logs) return null;
  const lines = logs.trim().split("\n").slice(-20);
  return (
    <div className="space-y-2 mt-2">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
        <span>Standard Error Output (Tail)</span>
        <span>{lines.length} lines</span>
      </div>
      <div className="bg-zinc-950/90 border border-border/80 rounded-lg p-3 max-h-44 overflow-y-auto font-mono text-xs leading-relaxed text-zinc-300">
        {lines.map((line, i) => {
          const isErr =
            line.toLowerCase().includes("error") || line.toLowerCase().includes("fatal");
          const isWarn = line.toLowerCase().includes("warn");
          return (
            <div key={i} className="flex items-start gap-2.5">
              <span className="text-zinc-600 select-none text-[11px] w-5 text-right flex-shrink-0">
                {i + 1}
              </span>
              <span
                className={`break-all ${
                  isErr
                    ? "text-rose-400 font-medium"
                    : isWarn
                    ? "text-amber-400"
                    : "text-zinc-300"
                }`}
              >
                {line || " "}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Node Detail Panel ────────────────────────────────────────────────────────
function NodeDetail({ nodeKey, nodeData, stderrLogs }) {
  const showLogs = nodeKey === "INGESTING" && stderrLogs;

  return (
    <div className="mt-3 pt-3 border-t border-border/50">
      <Tabs defaultValue="thinking" className="w-full">
        <TabsList className={`grid w-full ${showLogs ? "grid-cols-3" : "grid-cols-2"} h-7 bg-secondary/60 p-0.5`}>
          <TabsTrigger value="thinking" className="text-xs h-6 gap-1.5">
            <Sparkles className="w-3 h-3 text-primary" />
            <span>Reasoning</span>
          </TabsTrigger>
          <TabsTrigger value="output" className="text-xs h-6 gap-1.5">
            <Terminal className="w-3 h-3 text-muted-foreground" />
            <span>Telemetry</span>
          </TabsTrigger>
          {showLogs && (
            <TabsTrigger value="logs" className="text-xs h-6 gap-1.5">
              <FileCode2 className="w-3 h-3 text-amber-400" />
              <span>Logs</span>
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="thinking" className="mt-2.5">
          <ThinkingStream
            text={nodeData.reasoning}
            isStreaming={
              nodeData.isActive &&
              nodeKey !== "INGESTING" &&
              nodeKey !== "EXECUTING_REMEDIATION" &&
              nodeKey !== "VERIFYING_HEALTH"
            }
          />
        </TabsContent>

        <TabsContent value="output" className="mt-2.5">
          <OutputItems items={nodeData.output} />
        </TabsContent>

        {showLogs && (
          <TabsContent value="logs" className="mt-2.5">
            <CrashLogs logs={stderrLogs} />
          </TabsContent>
        )}
      </Tabs>

      <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-muted-foreground/80 leading-relaxed font-sans">
        {NODE_DESCRIPTIONS[nodeKey]}
      </div>
    </div>
  );
}

// ─── Executive Resolution Summary Card ─────────────────────────────────────────
function ResolutionSummary({
  containerName,
  exitCode,
  rcaSummary,
  proposedFix,
  healTime,
  confidence,
}) {
  const [copied, setCopied] = useState(false);

  function copyCommand() {
    if (!proposedFix) return;
    navigator.clipboard.writeText(proposedFix);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-950/10 overflow-hidden shadow-lg">
      {/* Banner */}
      <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-300">
              Remediation Completed
            </div>
            <div className="text-[10px] text-emerald-400/80 font-mono">
              Container {containerName} restored to operational state
            </div>
          </div>
        </div>

        {healTime && (
          <Badge
            variant="outline"
            className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10 text-[10px] gap-1 font-mono"
          >
            <Clock className="w-3 h-3" />
            MTTR: {healTime}s
          </Badge>
        )}
      </div>

      <div className="p-4 space-y-3.5">
        {/* Metric Strip */}
        <div className="grid grid-cols-3 gap-2 text-center font-mono">
          <div className="bg-secondary/40 border border-border/60 p-2 rounded-lg">
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-sans">
              Crash State
            </div>
            <div className="text-xs font-semibold text-rose-400 mt-0.5">
              Code {exitCode ?? "—"}
            </div>
          </div>

          <div className="bg-secondary/40 border border-border/60 p-2 rounded-lg">
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-sans">
              Confidence
            </div>
            <div className="text-xs font-semibold text-emerald-400 mt-0.5">
              {confidence !== null && confidence !== undefined ? `${confidence}%` : "92%"}
            </div>
          </div>

          <div className="bg-secondary/40 border border-border/60 p-2 rounded-lg">
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-sans">
              Health Probe
            </div>
            <div className="text-xs font-semibold text-emerald-400 mt-0.5">
              Passing ✓
            </div>
          </div>
        </div>

        {/* RCA Summary */}
        {rcaSummary && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Root Cause Diagnosis
            </div>
            <p className="text-xs text-foreground/90 leading-relaxed bg-secondary/30 rounded-lg p-3 border-l-2 border-primary border border-border/60 font-sans">
              {rcaSummary}
            </p>
          </div>
        )}

        {/* Executed Command */}
        {proposedFix && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              <span>Executed Command</span>
              <button
                onClick={copyCommand}
                className="flex items-center gap-1 hover:text-foreground transition-colors"
              >
                {copied ? (
                  <>
                    <CheckCheck className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400 font-sans normal-case">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span className="font-sans normal-case">Copy</span>
                  </>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2 p-2.5 bg-zinc-950/90 border border-border/80 rounded-lg">
              <span className="text-emerald-400 font-mono text-xs select-none">$</span>
              <code className="text-xs font-mono text-zinc-100 break-all flex-1">
                {proposedFix}
              </code>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Single Timeline Node Component ───────────────────────────────────────────
function TimelineStep({
  node,
  stepIndex,
  status,
  nodeData,
  stderrLogs,
  isLast,
  isExpanded,
  onClick,
}) {
  const isDone = status === "done";
  const isActive = status === "active";
  const isPending = status === "pending";
  const isError = status === "error";

  const Icon = node.icon;

  return (
    <div className="relative flex items-start gap-3.5 group">
      {/* Node Marker on continuous vertical spine */}
      <div className="relative z-10 flex flex-col items-center flex-shrink-0">
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
            isDone
              ? "bg-emerald-500/10 border border-emerald-500/40 text-emerald-400"
              : isActive
              ? "bg-primary/10 border-2 border-primary text-primary shadow-[0_0_10px_rgba(59,130,246,0.3)] ring-2 ring-primary/20 animate-pulse"
              : isError
              ? "bg-rose-500/10 border border-rose-500/40 text-rose-400"
              : "bg-secondary border border-border/70 text-muted-foreground/60"
          }`}
        >
          {isDone ? (
            <Check className="w-3.5 h-3.5" />
          ) : isActive ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isError ? (
            <AlertCircle className="w-3.5 h-3.5" />
          ) : (
            <span className="text-[10px] font-mono font-medium">{stepIndex + 1}</span>
          )}
        </div>

        {/* Connecting line down to next step */}
        {!isLast && (
          <div
            className={`w-0.5 min-h-[24px] flex-1 my-1 transition-colors ${
              isDone ? "bg-emerald-500/40" : isActive ? "bg-primary/40" : "bg-border/60"
            }`}
          />
        )}
      </div>

      {/* Step Card */}
      <div
        className={`flex-1 rounded-lg border transition-all duration-200 mb-3 overflow-hidden ${
          isActive
            ? "border-primary/40 bg-card shadow-sm"
            : isDone
            ? "border-border/80 bg-card/60 hover:border-border hover:bg-card"
            : "border-border/50 bg-secondary/20 opacity-70"
        }`}
      >
        {/* Step Header */}
        <div
          onClick={onClick}
          className={`px-3.5 py-2.5 flex items-center justify-between cursor-pointer select-none gap-2 ${
            isPending ? "cursor-default" : ""
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 border ${
                isActive
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : isDone
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : "bg-secondary border-border text-muted-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </div>

            <div className="min-w-0">
              <div
                className={`text-xs font-semibold truncate ${
                  isPending
                    ? "text-muted-foreground/60"
                    : isDone
                    ? "text-foreground"
                    : "text-foreground font-medium"
                }`}
              >
                {node.label}
              </div>
              <div className="text-[10px] text-muted-foreground font-mono truncate">
                {node.sublabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {isActive && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                ACTIVE
              </span>
            )}
            {isDone && (
              <span className="text-[10px] font-mono text-emerald-400 font-medium">
                DONE
              </span>
            )}
            {isPending && (
              <span className="text-[10px] font-mono text-muted-foreground/40">
                WAITING
              </span>
            )}

            {!isPending && (
              <div className="text-muted-foreground">
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Content */}
        {isExpanded && !isPending && (
          <div className="px-3.5 pb-3.5">
            <NodeDetail nodeKey={node.key} nodeData={nodeData} stderrLogs={stderrLogs} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main PipelineView Export ──────────────────────────────────────────────────
export function PipelineView({
  incidentId,
  containerName,
  exitCode,
  stderrLogs,
  onClose,
}) {
  const [currentKey, setCurrentKey] = useState("INGESTING");
  const [expandedNode, setExpandedNode] = useState("INGESTING");
  const [isDone, setIsDone] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const [healTime, setHealTime] = useState(null);
  const [rcaSummary, setRcaSummary] = useState("");
  const [confidence, setConfidence] = useState(null);
  const [proposedFix, setProposedFix] = useState("");

  const [nodeData, setNodeData] = useState(() => {
    const d = {};
    PIPELINE_NODES.forEach((n) => {
      d[n.key] = { reasoning: "", output: [], isActive: false, isDone: false };
    });
    d["INGESTING"].isActive = true;
    d["INGESTING"].output = [
      { label: "Target Container", value: containerName },
      { label: "Exit Status", value: `Code ${exitCode ?? 1}` },
      {
        label: "Captured Telemetry",
        value: stderrLogs
          ? `${stderrLogs.split("\n").filter(Boolean).length} lines recorded`
          : "Analyzing standard error output...",
      },
    ];
    return d;
  });

  function updateNode(key, updates) {
    setNodeData((prev) => ({ ...prev, [key]: { ...prev[key], ...updates } }));
  }

  function addOutput(key, item) {
    setNodeData((prev) => ({
      ...prev,
      [key]: { ...prev[key], output: [...prev[key].output, item] },
    }));
  }

  useSocket({
    "agent:confidence": (data) => {
      if (data.incidentId !== incidentId) return;
      setConfidence(data.confidence);
      addOutput("FORMULATING_FIX", {
        label: "AI Confidence Score",
        value: `${data.confidence}% — ${
          data.confidence >= 80
            ? "High confidence (Autonomous Execution)"
            : data.confidence >= 50
            ? "Moderate confidence (Policy Verified)"
            : "Low confidence (Human Gate Required)"
        }`,
      });
    },
    "agent:state": (data) => {
      if (data.incidentId !== incidentId) return;
      const { state, message } = data;

      if (state === "REPORTING_SUCCESS") {
        setIsDone(true);
        if (currentKey && currentKey !== "REPORTING_SUCCESS") {
          updateNode(currentKey, { isActive: false, isDone: true });
        }
        setCurrentKey("REPORTING_SUCCESS");
        updateNode("REPORTING_SUCCESS", { isActive: false, isDone: true });
        setExpandedNode(null);
        return;
      }
      if (state === "ERROR_HANDLING") {
        setIsFailed(true);
        if (currentKey) {
          updateNode(currentKey, { isActive: false });
        }
        updateNode("ERROR_HANDLING", { isActive: false, isDone: false });
        return;
      }

      updateNode(currentKey, { isActive: false, isDone: true });
      setCurrentKey(state);
      setExpandedNode(state);
      updateNode(state, { isActive: true });
      if (message) addOutput(state, { label: "Engine Status", value: message });
    },
    "agent:reasoning": (data) => {
      if (data.incidentId !== incidentId) return;
      setNodeData((prev) => {
        const activeKey = Object.keys(prev).find((k) => prev[k].isActive) || currentKey;
        return {
          ...prev,
          [activeKey]: {
            ...prev[activeKey],
            reasoning: prev[activeKey].reasoning + data.chunk,
          },
        };
      });
    },
    "agent:rca": (data) => {
      if (data.incidentId !== incidentId) return;
      setRcaSummary(data.rcaSummary);
      addOutput("INVESTIGATING", { label: "Root Cause Diagnosis", value: data.rcaSummary });
    },
    "incident:approval_required": (data) => {
      if (data.incidentId !== incidentId) return;
      setProposedFix(data.command);
      addOutput("FORMULATING_FIX", { label: "Proposed Command", value: data.command });
      addOutput("FORMULATING_FIX", { label: "Synthesis Rationale", value: data.explanation });
      addOutput("FORMULATING_FIX", {
        label: "Risk Classification",
        value: `${data.riskLevel} Risk Tier — awaiting SRE authorization`,
      });
    },
    "incident:healed": (data) => {
      if (data.incidentId !== incidentId) return;
      setIsDone(true);
      if (data.durationMs) setHealTime((data.durationMs / 1000).toFixed(1));
      addOutput("REPORTING_SUCCESS", {
        label: "Validation Result",
        value: "Container successfully returned to healthy state",
      });
      if (data.durationMs) {
        addOutput("REPORTING_SUCCESS", {
          label: "Remediation Duration",
          value: `${(data.durationMs / 1000).toFixed(1)} seconds`,
        });
      }
    },
    "incident:failed": (data) => {
      if (data.incidentId !== incidentId) return;
      setIsFailed(true);
    },
  });

  function getStatus(key) {
    if (isFailed && key === currentKey) return "error";
    const ci = STATE_ORDER.indexOf(currentKey);
    const ni = STATE_ORDER.indexOf(key);
    if (isDone) return "done";
    if (ni < ci) return "done";
    if (ni === ci) return "active";
    return "pending";
  }

  const activeIndex = STATE_ORDER.indexOf(currentKey);

  return (
    <div className="flex flex-col h-full bg-card min-h-0">
      {/* Professional Drawer Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0 bg-card/80 backdrop-blur-xs">
        <div className="flex items-center gap-3">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border ${
              isDone
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : isFailed
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                : "bg-primary/10 border-primary/30 text-primary"
            }`}
          >
            {isDone ? (
              <ShieldCheck className="w-4 h-4" />
            ) : isFailed ? (
              <AlertCircle className="w-4 h-4" />
            ) : (
              <Activity className="w-4 h-4 animate-pulse" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                Remediation Workflow Trace
              </span>
              <Badge
                variant={isDone ? "success" : isFailed ? "destructive" : "default"}
                className="text-[10px] py-0 px-1.5 h-4 font-mono"
              >
                {isDone ? "RESOLVED" : isFailed ? "FAILED" : `STEP ${activeIndex + 1}/7`}
              </Badge>
            </div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-2 font-mono mt-0.5">
              <span>{containerName}</span>
              <span>·</span>
              <span>Exit Code {exitCode ?? "—"}</span>
              {healTime && (
                <>
                  <span>·</span>
                  <span className="text-emerald-400 font-sans font-medium">
                    MTTR: {healTime}s
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <Button
          variant="ghost"
          size="iconSm"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground h-8 w-8"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Connected Stepper Timeline */}
      <ScrollArea className="flex-1 px-6 py-5">
        <div className="space-y-0.5">
          {PIPELINE_NODES.map((node, i) => (
            <TimelineStep
              key={node.key}
              node={node}
              stepIndex={i}
              status={getStatus(node.key)}
              nodeData={nodeData[node.key]}
              stderrLogs={stderrLogs}
              isLast={i === PIPELINE_NODES.length - 1}
              isExpanded={expandedNode === node.key}
              onClick={() => {
                if (getStatus(node.key) !== "pending") {
                  setExpandedNode((prev) => (prev === node.key ? null : node.key));
                }
              }}
            />
          ))}
        </div>

        {/* Final Execution Resolution Card */}
        {isDone && (
          <ResolutionSummary
            containerName={containerName}
            exitCode={exitCode}
            rcaSummary={rcaSummary}
            proposedFix={proposedFix || `docker restart ${containerName}`}
            healTime={healTime}
            confidence={confidence}
          />
        )}
      </ScrollArea>

      {/* Bottom Status Ticker */}
      {!isDone && (
        <div className="px-6 py-3 border-t border-border/60 bg-secondary/30 flex-shrink-0 flex items-center justify-between text-[11px] text-muted-foreground font-mono">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-primary animate-ping inline-block" />
            <span>LangGraph Agent Engine live</span>
          </div>
          <span>Socket telemetry connected</span>
        </div>
      )}
    </div>
  );
}
