import { useState, useRef, useEffect } from "react";
import { X, ChevronDown, ChevronUp, CheckCircle, Circle, Loader2, AlertCircle, ArrowDown, Clock, Terminal, Zap } from "lucide-react";
import { useSocket } from "../../hooks/useSocket";

const PIPELINE_NODES = [
  { key:"INGESTING",             label:"Crash Detected",          sublabel:"Log ingestion",     icon:"🔴", color:"red"    },
  { key:"RETRIEVING_CONTEXT",    label:"Knowledge Base Search",   sublabel:"RAG retrieval",     icon:"🔍", color:"purple" },
  { key:"INVESTIGATING",         label:"AI Root Cause Analysis",  sublabel:"LLM reasoning",     icon:"🧠", color:"blue"   },
  { key:"FORMULATING_FIX",       label:"Fix Formulation",         sublabel:"Command generation", icon:"⚙️", color:"yellow" },
  { key:"EXECUTING_REMEDIATION", label:"Executing Fix",           sublabel:"Docker SDK",        icon:"🔧", color:"orange" },
  { key:"VERIFYING_HEALTH",      label:"Health Verification",     sublabel:"Recovery check",    icon:"🩺", color:"teal"   },
  { key:"REPORTING_SUCCESS",     label:"Healed",                  sublabel:"Incident closed",   icon:"✅", color:"green"  },
];

const NODE_DESCRIPTIONS = {
  INGESTING:             "AutoOps received a crash event from Docker. It fetched the last 100 lines of stderr logs and created a new incident in MongoDB.",
  RETRIEVING_CONTEXT:    "The error text was embedded as a vector and searched against 13 SRE playbooks in ChromaDB. The top 3 most similar past incidents were retrieved.",
  INVESTIGATING:         "Llama 3.2 (running locally on your GPU) received the crash logs + playbook context and identified the root cause.",
  FORMULATING_FIX:       "The AI was asked to produce a safe shell command to fix the issue and classify its risk level (LOW = auto-execute, HIGH = ask engineer).",
  EXECUTING_REMEDIATION: "The approved fix command was sent to the Docker Python SDK and executed on the container.",
  VERIFYING_HEALTH:      "AutoOps polls the container status every 4 seconds, up to 5 times, confirming it's running before marking the incident healed.",
  REPORTING_SUCCESS:     "The container is healthy. Incident saved to MongoDB with full diagnosis, fix command, and heal time.",
};

const STATE_ORDER = PIPELINE_NODES.map(n => n.key);

const COLORS = {
  red:    "border-red-500/50 bg-red-500/10 text-red-400",
  purple: "border-purple-500/50 bg-purple-500/10 text-purple-400",
  blue:   "border-blue-500/50 bg-blue-500/10 text-blue-400",
  yellow: "border-yellow-500/50 bg-yellow-500/10 text-yellow-400",
  orange: "border-orange-500/50 bg-orange-500/10 text-orange-400",
  teal:   "border-teal-500/50 bg-teal-500/10 text-teal-400",
  green:  "border-green-500/50 bg-green-500/10 text-green-400",
  gray:   "border-white/10 bg-white/[0.02] text-white/20",
};

// ─── Claude-style streaming thinking bubble ───────────────────────────────────
function ThinkingBubble({ text, isStreaming }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text]);

  if (!text && !isStreaming) return null;

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-6 h-6 rounded-full bg-brand-600/30 flex items-center justify-center flex-shrink-0">
          <span className="text-[10px]">🧠</span>
        </div>
        <span className="text-[11px] font-medium text-brand-400">AI thinking</span>
        {isStreaming && (
          <span className="text-[10px] text-white/30 animate-pulse">● live</span>
        )}
      </div>
      <div
        ref={ref}
        className="ml-8 max-h-44 overflow-y-auto rounded-xl rounded-tl-sm bg-brand-600/[0.08] border border-brand-600/20 px-3 py-2.5"
      >
        {text ? (
          <p className="text-[12px] text-white/70 leading-relaxed whitespace-pre-wrap font-mono">
            {text}
            {isStreaming && (
              <span className="inline-block w-[2px] h-[14px] bg-brand-400 animate-pulse ml-0.5 align-middle rounded-full" />
            )}
          </p>
        ) : (
          <div className="flex items-center gap-2">
            <span className="inline-block w-[2px] h-[14px] bg-brand-400 animate-pulse rounded-full" />
            <span className="text-[12px] text-white/30">Generating response...</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Output items list ─────────────────────────────────────────────────────────
function OutputItems({ items }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="mt-3 space-y-2">
      {items.map((item, i) => (
        <div key={i} className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2">
          {item.label && (
            <div className="text-[10px] font-medium text-white/30 uppercase tracking-wider mb-1">{item.label}</div>
          )}
          <div className="text-[12px] text-white/65 leading-relaxed">{item.value}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Crash logs display ────────────────────────────────────────────────────────
function CrashLogs({ logs }) {
  if (!logs) return null;
  const lines = logs.trim().split("\n").slice(-15); // last 15 lines
  return (
    <div className="mt-3">
      <div className="text-[10px] font-medium text-white/30 uppercase tracking-wider mb-1.5">Stderr logs (last 15 lines)</div>
      <div className="bg-black/30 border border-white/[0.06] rounded-lg p-2.5 max-h-32 overflow-y-auto">
        {lines.map((line, i) => (
          <div key={i} className={`text-[11px] font-mono leading-relaxed ${
            line.toLowerCase().includes("error") || line.toLowerCase().includes("fatal")
              ? "text-red-400"
              : line.toLowerCase().includes("warn")
              ? "text-yellow-400"
              : "text-white/40"
          }`}>{line || " "}</div>
        ))}
      </div>
    </div>
  );
}

// ─── Tabs inside a node ────────────────────────────────────────────────────────
function NodeDetail({ nodeKey, nodeData, stderrLogs }) {
  const [tab, setTab] = useState("thinking");
  const showLogs = nodeKey === "INGESTING" && stderrLogs;

  return (
    <div className="mt-3 border-t border-white/[0.06] pt-3">
      {/* Tab strip */}
      <div className="flex gap-1 mb-3">
        {[
          { key:"thinking", label:"🧠 AI Thinking" },
          { key:"output",   label:"⚡ Output" },
          ...(showLogs ? [{ key:"logs", label:"📄 Crash Logs" }] : []),
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
              tab === t.key
                ? "bg-brand-600/20 text-brand-400 border border-brand-600/30"
                : "text-white/25 hover:text-white/50"
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === "thinking" && (
        <ThinkingBubble text={nodeData.reasoning} isStreaming={nodeData.isActive && nodeKey !== "INGESTING" && nodeKey !== "EXECUTING_REMEDIATION" && nodeKey !== "VERIFYING_HEALTH"} />
      )}
      {tab === "output" && <OutputItems items={nodeData.output} />}
      {tab === "logs"   && <CrashLogs logs={stderrLogs} />}

      {/* Node description */}
      <p className="text-[11px] text-white/25 leading-relaxed mt-3 pt-3 border-t border-white/[0.04] italic">
        {NODE_DESCRIPTIONS[nodeKey]}
      </p>
    </div>
  );
}

// ─── Final healing summary card ────────────────────────────────────────────────
function HealingSummary({ containerName, exitCode, rcaSummary, proposedFix, healTime, confidence }) {
  return (
    <div className="mt-4 border border-green-500/30 bg-green-500/[0.06] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="bg-green-500/10 px-4 py-3 border-b border-green-500/20">
        <div className="flex items-center gap-2">
          <span className="text-lg">✅</span>
          <div>
            <div className="text-sm font-semibold text-green-300">Container Healed Successfully</div>
            <div className="text-[11px] text-green-400/60">{containerName} is back online</div>
          </div>
          {healTime && (
            <div className="ml-auto flex items-center gap-1 text-[11px] text-green-400/70">
              <Clock className="w-3 h-3" /> {healTime}s
            </div>
          )}
        </div>
      </div>

      {/* Summary rows */}
      <div className="px-4 py-3 space-y-3">
        {/* Before/After */}
        <div className="flex items-center gap-3">
          <div className="flex-1 px-3 py-2 bg-red-500/10 border border-red-500/20 rounded-lg text-center">
            <div className="text-[10px] text-red-400/60 uppercase tracking-wider mb-0.5">Before</div>
            <div className="text-xs text-red-400 font-medium">Container DOWN</div>
            <div className="text-[11px] text-red-400/50 font-mono">exit {exitCode}</div>
          </div>
          <div className="text-white/20 text-lg">→</div>
          <div className="flex-1 px-3 py-2 bg-green-500/10 border border-green-500/20 rounded-lg text-center">
            <div className="text-[10px] text-green-400/60 uppercase tracking-wider mb-0.5">After</div>
            <div className="text-xs text-green-400 font-medium">Container UP</div>
            <div className="text-[11px] text-green-400/50 font-mono">running ✓</div>
          </div>
        </div>

        {/* Why it crashed */}
        {rcaSummary && (
          <div>
            <div className="text-[10px] font-medium text-white/30 uppercase tracking-wider mb-1.5">
              🧠 Why it crashed (AI diagnosis)
            </div>
            <p className="text-[12px] text-white/60 leading-relaxed bg-white/[0.03] rounded-lg px-3 py-2.5 border border-white/[0.05]">
              {rcaSummary}
            </p>
          </div>
        )}

        {/* Confidence */}
        {confidence !== null && confidence !== undefined && (
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-white/30">AI Confidence Score</span>
            <div className="flex items-center gap-2">
              <div className="w-24 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${confidence >= 80 ? "bg-green-400" : confidence >= 50 ? "bg-yellow-400" : "bg-red-400"}`} style={{ width: `${confidence}%` }} />
              </div>
              <span className={`text-[12px] font-mono font-medium ${confidence >= 80 ? "text-green-400" : confidence >= 50 ? "text-yellow-400" : "text-red-400"}`}>{confidence}%</span>
            </div>
          </div>
        )}
        {/* What was done */}
        {proposedFix && (
          <div>
            <div className="text-[10px] font-medium text-white/30 uppercase tracking-wider mb-1.5">
              🔧 What AutoOps did
            </div>
            <div className="flex items-center gap-2 px-3 py-2 bg-black/20 border border-white/[0.06] rounded-lg">
              <Terminal className="w-3.5 h-3.5 text-brand-400 flex-shrink-0" />
              <code className="text-[12px] text-white font-mono">{proposedFix}</code>
            </div>
          </div>
        )}

        {/* Time taken */}
        {healTime && (
          <div className="flex items-center justify-between pt-1 border-t border-white/[0.04]">
            <span className="text-[11px] text-white/30">Total healing time</span>
            <span className="text-[12px] font-mono text-green-400 font-medium">{healTime} seconds</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Single pipeline node ──────────────────────────────────────────────────────
function PipelineNode({ node, status, nodeData, stderrLogs, isLast, isExpanded, onClick }) {
  const colorClass = COLORS[status === "pending" ? "gray" : node.color];
  const isDone     = status === "done";
  const isActive   = status === "active";
  const isPending  = status === "pending";
  const isError    = status === "error";

  return (
    <div>
      <div
        onClick={onClick}
        className={`border rounded-xl overflow-hidden transition-all duration-300 cursor-pointer
          ${colorClass}
          ${isExpanded ? "ring-1 ring-inset ring-white/10" : "hover:brightness-110"}
          ${isActive ? "shadow-lg" : ""}
        `}
      >
        {/* Active shimmer */}
        {isActive && (
          <div className="h-0.5 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-pulse" />
        )}

        {/* Node header row */}
        <div className="flex items-center gap-3 px-3 py-2.5">
          <div className="flex-shrink-0">
            {isError   && <AlertCircle className="w-4 h-4 text-red-400" />}
            {isDone    && <CheckCircle  className="w-4 h-4 text-green-400" />}
            {isActive  && <Loader2      className="w-4 h-4 text-white/70 animate-spin" />}
            {isPending && <Circle       className="w-4 h-4 text-white/15" />}
          </div>
          <span className={`text-base flex-shrink-0 ${isPending ? "opacity-20" : ""}`}>{node.icon}</span>
          <div className="flex-1 min-w-0">
            <div className={`text-[13px] font-medium leading-tight ${
              isPending ? "text-white/15" : isDone ? "text-white/60" : "text-white"
            }`}>{node.label}</div>
            <div className={`text-[10px] mt-0.5 ${isPending ? "text-white/10" : "text-white/25"}`}>{node.sublabel}</div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {isActive && <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-current text-current opacity-70">running</span>}
            {isDone   && <span className="text-[10px] text-green-400/60">done ✓</span>}
            {!isPending && (
              isExpanded
                ? <ChevronUp   className="w-3.5 h-3.5 text-white/20" />
                : <ChevronDown className="w-3.5 h-3.5 text-white/20" />
            )}
          </div>
        </div>

        {/* Expanded content */}
        {isExpanded && !isPending && (
          <div className="px-3 pb-3">
            <NodeDetail nodeKey={node.key} nodeData={nodeData} stderrLogs={stderrLogs} />
          </div>
        )}
      </div>

      {/* Connector */}
      {!isLast && (
        <div className="flex flex-col items-center py-0.5">
          <div className={`w-px h-4 ${isDone || isActive ? "bg-white/20" : "bg-white/[0.05]"}`} />
          <ArrowDown className={`w-3 h-3 ${isDone || isActive ? "text-white/20" : "text-white/[0.05]"}`} />
        </div>
      )}
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export function PipelineView({ incidentId, containerName, exitCode, stderrLogs, onClose }) {
  const [currentKey,   setCurrentKey]   = useState("INGESTING");
  const [expandedNode, setExpandedNode] = useState("INGESTING");
  const [isDone,       setIsDone]       = useState(false);
  const [isFailed,     setIsFailed]     = useState(false);
  const [healTime,     setHealTime]     = useState(null);
  const [rcaSummary,   setRcaSummary]   = useState("");
  const [confidence,   setConfidence]   = useState(null);
  const [proposedFix,  setProposedFix]  = useState("");

  const [nodeData, setNodeData] = useState(() => {
    const d = {};
    PIPELINE_NODES.forEach(n => { d[n.key] = { reasoning: "", output: [], isActive: false, isDone: false }; });
    d["INGESTING"].isActive = true;
    d["INGESTING"].output = [
      { label: "Container",  value: containerName },
      { label: "Exit Code",  value: String(exitCode) },
      { label: "Log Lines",  value: stderrLogs ? `${stderrLogs.split("\n").filter(Boolean).length} lines captured` : "Fetching..." },
    ];
    return d;
  });

  function updateNode(key, updates) {
    setNodeData(prev => ({ ...prev, [key]: { ...prev[key], ...updates } }));
  }

  function addOutput(key, item) {
    setNodeData(prev => ({ ...prev, [key]: { ...prev[key], output: [...prev[key].output, item] } }));
  }

  useSocket({
    "agent:confidence": (data) => {
      if (data.incidentId !== incidentId) return;
      setConfidence(data.confidence);
      addOutput("FORMULATING_FIX", { label: "AI Confidence", value: `${data.confidence}% — ${data.confidence >= 80 ? "High confidence, auto-executing" : data.confidence >= 50 ? "Medium confidence, proceeding" : "Low confidence, escalating to human approval"}` });
    },
    "agent:state": (data) => {
      if (data.incidentId !== incidentId) return;
      const { state, message } = data;

      if (state === "REPORTING_SUCCESS") {
        setIsDone(true);
        setCurrentKey("REPORTING_SUCCESS");
        updateNode("REPORTING_SUCCESS", { isActive: false, isDone: true });
        setExpandedNode(null); // collapse all — show summary instead
        return;
      }
      if (state === "ERROR_HANDLING") {
        setIsFailed(true);
        updateNode(currentKey, { isActive: false });
        return;
      }

      // Mark previous done, activate current
      updateNode(currentKey, { isActive: false, isDone: true });
      setCurrentKey(state);
      setExpandedNode(state); // auto-expand active node
      updateNode(state, { isActive: true });
      if (message) addOutput(state, { label: "Status", value: message });
    },

    "agent:reasoning": (data) => {
      if (data.incidentId !== incidentId) return;
      // Append to whichever node is currently active
      setNodeData(prev => {
        const activeKey = Object.keys(prev).find(k => prev[k].isActive) || currentKey;
        return { ...prev, [activeKey]: { ...prev[activeKey], reasoning: prev[activeKey].reasoning + data.chunk } };
      });
    },

    "agent:rca": (data) => {
      if (data.incidentId !== incidentId) return;
      setRcaSummary(data.rcaSummary);
      addOutput("INVESTIGATING", { label: "Root Cause", value: data.rcaSummary });
    },

    "incident:approval_required": (data) => {
      if (data.incidentId !== incidentId) return;
      setProposedFix(data.command);
      addOutput("FORMULATING_FIX", { label: "Proposed Command",  value: data.command });
      addOutput("FORMULATING_FIX", { label: "AI Explanation",    value: data.explanation });
      addOutput("FORMULATING_FIX", { label: "Risk Level",        value: `${data.riskLevel} — awaiting your approval` });
    },

    "incident:healed": (data) => {
      if (data.incidentId !== incidentId) return;
      setIsDone(true);
      if (data.durationMs) setHealTime((data.durationMs / 1000).toFixed(1));
      addOutput("REPORTING_SUCCESS", { label: "Result",    value: "Container is healthy ✅" });
      if (data.durationMs) addOutput("REPORTING_SUCCESS", { label: "Heal Time", value: `${(data.durationMs/1000).toFixed(1)} seconds` });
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
    if (ni < ci)  return "done";
    if (ni === ci) return "active";
    return "pending";
  }

  return (
    <div className="flex flex-col h-full bg-surface-100 border-l border-white/[0.06]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.06] flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
            isDone ? "bg-green-400" : isFailed ? "bg-red-400" : "bg-brand-400 animate-pulse"
          }`} />
          <div>
            <div className="text-[13px] font-semibold text-white">
              {isDone ? "Healing Complete" : isFailed ? "Healing Failed" : "AutoOps Pipeline"}
            </div>
            <div className="text-[10px] text-white/30 mt-0.5">
              <span className="font-mono text-white/40">{containerName}</span>
              {healTime && <span className="text-green-400 ml-1.5">· healed in {healTime}s</span>}
            </div>
          </div>
        </div>
        <button onClick={onClose} className="text-white/20 hover:text-white/60 transition-colors ml-2">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable pipeline */}
      <div className="flex-1 overflow-y-auto px-3 py-3">

        {/* Pipeline nodes */}
        <div>
          {PIPELINE_NODES.map((node, i) => (
            <PipelineNode
              key={node.key}
              node={node}
              status={getStatus(node.key)}
              nodeData={nodeData[node.key]}
              stderrLogs={stderrLogs}
              isLast={i === PIPELINE_NODES.length - 1}
              isExpanded={expandedNode === node.key}
              onClick={() => {
                if (getStatus(node.key) !== "pending") {
                  setExpandedNode(prev => prev === node.key ? null : node.key);
                }
              }}
            />
          ))}
        </div>

        {/* Final healing summary card — shown when done */}
        {isDone && (
          <HealingSummary
            containerName={containerName}
            exitCode={exitCode}
            rcaSummary={rcaSummary}
            proposedFix={proposedFix || "docker restart " + containerName}
            healTime={healTime}
            confidence={confidence}
          />
        )}
      </div>

      {/* Footer hint */}
      {!isDone && (
        <div className="px-3 py-2 border-t border-white/[0.04] flex-shrink-0">
          <p className="text-[10px] text-white/20 text-center">
            Click any lit step to see crash logs · AI thinking · output
          </p>
        </div>
      )}
    </div>
  );
}
