import { Cpu, MemoryStick, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { AreaChart, Area, ResponsiveContainer } from "recharts";
import { useState, useEffect, useRef } from "react";
import { StatusDot, Badge, statusToBadge } from "../ui";
import { Card } from "../ui/card";

export function ContainerCard({ container, incident, onClick }) {
  const { name, status, cpu = 0, mem = 0, memMB = 0, memLimitMB = 0, uptime, image, ports = [] } = container;
  const [history, setHistory] = useState([{ cpu: 0, mem: 0 }]);
  const historyRef = useRef([{ cpu: 0, mem: 0 }]);

  useEffect(() => {
    const point = { cpu: cpu || 0, mem: mem || 0 };
    historyRef.current = [...historyRef.current.slice(-29), point];
    setHistory([...historyRef.current]);
  }, [cpu, mem]);

  const isCrashed = ["crashed", "detecting", "diagnosing", "pending_approval", "executing", "verifying"].includes(status);
  const isHealed  = status === "healed";

  const badge = statusToBadge(incident?.status || status);

  return (
    <Card
      onClick={onClick}
      className={`
        p-5 cursor-pointer transition-shadow duration-150 select-none relative overflow-hidden group rounded-2xl
        border border-slate-200/80 dark:border-border shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700
        ${isCrashed ? "border-rose-500/50 bg-rose-50/50 dark:bg-rose-950/10 animate-pulse-red" : "bg-white dark:bg-card"}
        ${isHealed  ? "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/10 animate-healed-flash" : ""}
      `}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <StatusDot status={isCrashed ? "crashed" : status} />
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-foreground truncate">
            {name}
          </span>
        </div>
        <Badge variant={badge.variant}>{badge.label}</Badge>
      </div>

      {/* Image Tag */}
      <div className="text-[11px] font-mono text-slate-400 dark:text-muted-foreground truncate mb-3">
        {image || "—"}
      </div>

      {/* Sparkline stats */}
      <div className="space-y-2.5 mt-1">
        {/* CPU metric */}
        <div className="bg-slate-50/80 dark:bg-secondary/30 rounded-xl p-2.5 border border-slate-100 dark:border-border/40">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-muted-foreground">
              <Cpu className="w-3 h-3 text-primary" /> CPU
            </div>
            <span className={`text-[11px] font-mono font-semibold ${cpu > 80 ? "text-rose-500 dark:text-rose-400" : "text-slate-900 dark:text-foreground"}`}>
              {cpu.toFixed(1)}%
            </span>
          </div>
          <div className="h-7 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={`cpuGrad-${name}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={cpu > 80 ? "#f43f5e" : "#3b82f6"} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={cpu > 80 ? "#f43f5e" : "#3b82f6"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="cpu"
                  stroke={cpu > 80 ? "#f43f5e" : "#3b82f6"}
                  strokeWidth={1.5}
                  fill={`url(#cpuGrad-${name})`}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Memory metric */}
        <div className="bg-slate-50/80 dark:bg-secondary/30 rounded-xl p-2.5 border border-slate-100 dark:border-border/40">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-muted-foreground">
              <MemoryStick className="w-3 h-3 text-purple-500 dark:text-purple-400" /> Memory
            </div>
            <span className={`text-[11px] font-mono font-semibold ${mem > 85 ? "text-rose-500 dark:text-rose-400" : "text-slate-900 dark:text-foreground"}`}>
              {memMB > 0 ? `${memMB}MB` : `${mem.toFixed(1)}%`}
            </span>
          </div>
          <div className="h-7 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={`memGrad-${name}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={mem > 85 ? "#f43f5e" : "#a855f7"} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={mem > 85 ? "#f43f5e" : "#a855f7"} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="mem"
                  stroke={mem > 85 ? "#f43f5e" : "#a855f7"}
                  strokeWidth={1.5}
                  fill={`url(#memGrad-${name})`}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Footer Uptime & Port */}
      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 dark:border-border/50 text-[11px] text-slate-500 dark:text-muted-foreground">
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-slate-400" />
          <span className="truncate">{uptime || "—"}</span>
        </div>
        {ports.length > 0 && (
          <code className="text-[10px] font-mono bg-slate-100 dark:bg-secondary/80 text-slate-600 dark:text-muted-foreground px-1.5 py-0.5 rounded-md border border-slate-200/60 dark:border-border/50 truncate">
            {ports[0]}
          </code>
        )}
      </div>

      {/* Active Incident Warning Bar */}
      {isCrashed && incident && (
        <div className="mt-2.5 pt-2.5 border-t border-rose-500/30 space-y-1">
          {incident.scenarioLabel && (
            <div className="text-[11px] font-medium text-rose-400 truncate">
              {incident.scenarioLabel}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 animate-pulse" />
            <span className="text-[11px] font-medium truncate">
              {incident.status === "pending_approval"
                ? "Approval Required"
                : `AI Agent: ${incident.status}...`}
            </span>
          </div>
        </div>
      )}

      {/* Healed Notification Bar */}
      {isHealed && incident && (
        <div className="mt-2.5 pt-2.5 border-t border-emerald-500/30 flex items-center gap-1.5 text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-[11px] font-medium">
            Healed in {incident.durationMs ? `${(incident.durationMs / 1000).toFixed(1)}s` : "—"}
          </span>
        </div>
      )}
    </Card>
  );
}
