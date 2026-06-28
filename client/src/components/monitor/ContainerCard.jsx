import { Cpu, MemoryStick, Clock, AlertTriangle } from "lucide-react";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import { useState, useEffect, useRef } from "react";
import { StatusDot, Badge, statusToBadge } from "../ui";

export function ContainerCard({ container, incident, onClick }) {
  const { name, status, cpu = 0, mem = 0, memMB = 0, memLimitMB = 0, uptime, image, ports = [] } = container;
  const [history, setHistory] = useState([{ cpu: 0, mem: 0 }]);
  const historyRef = useRef([{ cpu: 0, mem: 0 }]);

  useEffect(() => {
    const point = { cpu: cpu || 0, mem: mem || 0 };
    historyRef.current = [...historyRef.current.slice(-29), point];
    setHistory([...historyRef.current]);
  }, [cpu, mem]);

  const isCrashed  = ["crashed", "detecting", "diagnosing", "pending_approval", "executing", "verifying"].includes(status);
  const isHealed   = status === "healed";
  const isRunning  = status === "running";

  const badge = statusToBadge(incident?.status || status);

  return (
    <div
      onClick={onClick}
      className={`
        card p-4 cursor-pointer transition-all duration-300 select-none
        hover:border-white/10 hover:bg-white/[0.03]
        ${isCrashed ? "border-red-500/40 animate-pulse-red" : ""}
        ${isHealed  ? "border-green-500/30 animate-healed-flash" : ""}
        ${onClick   ? "hover:scale-[1.01]" : ""}
      `}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <StatusDot status={isCrashed ? "crashed" : status} />
          <span className="text-sm font-medium text-white truncate">{name}</span>
        </div>
        <Badge color={badge.color}>{badge.label}</Badge>
      </div>

      {/* Image */}
      <div className="text-[11px] text-white/30 truncate mb-3">{image || "—"}</div>

      {/* Sparkline stats */}
      <div className="space-y-2 mt-1">
        {/* CPU sparkline */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1 text-[11px] text-white/40">
              <Cpu className="w-3 h-3" /> CPU
            </div>
            <span className={`text-[11px] font-mono ${cpu > 80 ? "text-red-400" : "text-white/60"}`}>{cpu.toFixed(1)}%</span>
          </div>
          <div className="h-8">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={`cpuGrad-${name}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={cpu > 80 ? "#EF4444" : "#3B82F6"} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={cpu > 80 ? "#EF4444" : "#3B82F6"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="cpu" stroke={cpu > 80 ? "#EF4444" : "#3B82F6"} strokeWidth={1.5} fill={`url(#cpuGrad-${name})`} dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        {/* Memory sparkline */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1 text-[11px] text-white/40">
              <MemoryStick className="w-3 h-3" /> Memory
            </div>
            <span className={`text-[11px] font-mono ${mem > 85 ? "text-red-400" : "text-white/60"}`}>
              {memMB > 0 ? `${memMB}MB` : `${mem.toFixed(1)}%`}
            </span>
          </div>
          <div className="h-8">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={`memGrad-${name}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={mem > 85 ? "#EF4444" : "#8B5CF6"} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={mem > 85 ? "#EF4444" : "#8B5CF6"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="mem" stroke={mem > 85 ? "#EF4444" : "#8B5CF6"} strokeWidth={1.5} fill={`url(#memGrad-${name})`} dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/[0.05]">
        <div className="flex items-center gap-1 text-[11px] text-white/30">
          <Clock className="w-3 h-3" />
          <span className="truncate">{uptime || "—"}</span>
        </div>
        {ports.length > 0 && (
          <span className="text-[11px] text-white/30 font-mono truncate">
            {ports[0]}
          </span>
        )}
      </div>

      {/* Active incident banner */}
      {isCrashed && incident && (
        <div className="mt-3 pt-3 border-t border-red-500/20 space-y-1.5">
          {incident.scenarioLabel && (
            <div className="text-[11px] font-medium text-red-300 truncate">
              {incident.scenarioLabel}
            </div>
          )}
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />
            <span className="text-[11px] text-red-400 truncate">
              {incident.status === "pending_approval"
                ? "⚠ Waiting for your approval"
                : `AI is ${incident.status}...`}
            </span>
          </div>
        </div>
      )}

      {/* Healed banner */}
      {isHealed && incident && (
        <div className="mt-3 pt-3 border-t border-green-500/20 flex items-center gap-2">
          <span className="text-[11px] text-green-400">
            ✅ Healed in {incident.durationMs ? `${(incident.durationMs / 1000).toFixed(1)}s` : "—"}
          </span>
        </div>
      )}
    </div>
  );
}
