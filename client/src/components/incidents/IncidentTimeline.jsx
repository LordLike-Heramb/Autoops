import { useState, useEffect } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { TrendingUp, ShieldCheck, UserCheck, AlertTriangle } from "lucide-react";
import { api } from "../../lib/api";
import { Spinner } from "../ui";
import { MOCK_INCIDENTS } from "../../lib/mockData";

function buildChartData(incidents) {
  const days = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    days[key] = { date: key, healed: 0, failed: 0, manual: 0 };
  }
  incidents.forEach((inc) => {
    const key = new Date(inc.crashedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    if (!days[key]) return;
    if (inc.outcome === "healed" && inc.humanAction === "auto") days[key].healed++;
    else if (inc.outcome === "healed") days[key].manual++;
    else days[key].failed++;
  });
  return Object.values(days);
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const dayTotal = payload.reduce((acc, curr) => acc + (curr.value || 0), 0);

  return (
    <div className="bg-popover/95 backdrop-blur-sm border border-border rounded-lg p-3 text-xs shadow-xl min-w-[180px]">
      <div className="flex items-center justify-between border-b border-border/60 pb-1.5 mb-2">
        <span className="font-semibold text-foreground">{label}</span>
        <span className="text-[10px] text-muted-foreground font-mono">
          {dayTotal} {dayTotal === 1 ? "incident" : "incidents"}
        </span>
      </div>
      <div className="space-y-1.5">
        {payload.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor: item.color,
                  boxShadow: `0 0 6px ${item.color}80`,
                }}
              />
              <span className="text-muted-foreground capitalize">{item.name}</span>
            </div>
            <span className="font-mono font-semibold text-foreground">
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export function IncidentTimeline({ onDataLoad }) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/api/incidents?limit=200")
      .then((r) => {
        const chart = buildChartData(r.data.incidents || []);
        setData(chart);
        onDataLoad?.(r.data.incidents || []);
      })
      .catch(() => {
        const chart = buildChartData(MOCK_INCIDENTS);
        setData(chart);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="h-44 flex items-center justify-center">
        <Spinner size={5} />
      </div>
    );
  }

  const total = data.reduce((a, d) => a + d.healed + d.manual + d.failed, 0);
  if (total === 0) {
    return (
      <div className="h-32 flex items-center justify-center text-xs text-muted-foreground">
        No incidents recorded in the past 7 days
      </div>
    );
  }

  const totalHealed = data.reduce((a, d) => a + d.healed, 0);
  const totalManual = data.reduce((a, d) => a + d.manual, 0);
  const totalFailed = data.reduce((a, d) => a + d.failed, 0);

  return (
    <div className="w-full">
      {/* Header section with telemetry summary metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-foreground">
              Remediation Velocity
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-500/20 px-2.5 py-0.5 rounded-full">
              <TrendingUp className="w-3 h-3" />
              Past 7 Days
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-muted-foreground mt-0.5">
            Chronological distribution of auto-healed vs manual approved resolutions
          </p>
        </div>

        {/* Legend pill badges with live totals */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-500/20 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
            <span className="text-slate-500 dark:text-muted-foreground">Auto-healed:</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{totalHealed}</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-500/20 text-xs">
            <span className="w-2 h-2 rounded-full bg-amber-500 inline-block shadow-[0_0_6px_rgba(245,158,11,0.5)]" />
            <span className="text-slate-500 dark:text-muted-foreground">Human-approved:</span>
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{totalManual}</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-500/20 text-xs">
            <span className="w-2 h-2 rounded-full bg-rose-500 inline-block shadow-[0_0_6px_rgba(239,68,68,0.5)]" />
            <span className="text-slate-500 dark:text-muted-foreground">Failed:</span>
            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{totalFailed}</span>
          </div>
        </div>
      </div>

      {/* Stacked Area Chart with smooth gradients */}
      <ResponsiveContainer width="100%" height={160}>
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="fillAutoHealed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="fillManual" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="fillFailed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
            </linearGradient>
          </defs>

          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="hsl(var(--border) / 0.6)"
          />

          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          />

          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          />

          <Tooltip
            content={<CustomTooltip />}
            cursor={{
              stroke: "hsl(var(--muted-foreground) / 0.3)",
              strokeWidth: 1,
              strokeDasharray: "4 4",
            }}
          />

          <Area
            type="monotone"
            dataKey="healed"
            name="Auto-healed"
            stackId="1"
            stroke="#10b981"
            strokeWidth={2}
            fill="url(#fillAutoHealed)"
            isAnimationActive={false}
          />

          <Area
            type="monotone"
            dataKey="manual"
            name="Human-approved"
            stackId="1"
            stroke="#f59e0b"
            strokeWidth={2}
            fill="url(#fillManual)"
            isAnimationActive={false}
          />

          <Area
            type="monotone"
            dataKey="failed"
            name="Failed"
            stackId="1"
            stroke="#ef4444"
            strokeWidth={2}
            fill="url(#fillFailed)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
