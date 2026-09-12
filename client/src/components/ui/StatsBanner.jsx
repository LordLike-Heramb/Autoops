import { useState, useEffect } from "react";
import { Activity, CheckCircle2, UserCheck, Clock, TrendingUp } from "lucide-react";
import { api } from "../../lib/api";
import { useSocket } from "../../hooks/useSocket";
import { MOCK_INCIDENTS } from "../../lib/mockData";
import { Card } from "./card";

function StatCard({ icon: Icon, label, value, sub, colorClass = "text-foreground", bgClass = "bg-secondary/60" }) {
  return (
    <Card className="flex items-center gap-3.5 px-4 py-2.5 bg-card/60 backdrop-blur-xs border-border/80 shadow-none hover:border-border transition-colors">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${bgClass} ${colorClass}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <div className={`text-base font-bold leading-tight font-mono tracking-tight ${colorClass}`}>{value}</div>
        <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
        {sub && <div className="text-[10px] text-muted-foreground/60">{sub}</div>}
      </div>
    </Card>
  );
}

export function StatsBanner() {
  const [stats, setStats] = useState({
    total: 0, healed: 0, manual: 0, failed: 0, avgHealTime: null,
  });

  async function fetchStats() {
    try {
      const r = await api.get("/api/incidents?limit=200");
      const incidents = r.data.incidents || [];
      const total    = r.data.total || 0;
      const healed   = incidents.filter(i => i.outcome === "healed").length;
      const manual   = incidents.filter(i => i.humanAction === "approved" || i.humanAction === "edited").length;
      const failed   = incidents.filter(i => i.outcome === "failed").length;

      const healTimes = incidents
        .filter(i => i.durationMs && i.outcome === "healed")
        .map(i => i.durationMs);
      const avg = healTimes.length
        ? Math.round(healTimes.reduce((a, b) => a + b, 0) / healTimes.length / 1000)
        : null;

      setStats({ total, healed, manual, failed, avgHealTime: avg });
    } catch (_) {
      // Dev mode fallback
      const incidents = MOCK_INCIDENTS;
      const total    = incidents.length;
      const healed   = incidents.filter(i => i.outcome === "healed").length;
      const manual   = incidents.filter(i => i.humanAction === "approved" || i.humanAction === "edited").length;
      const failed   = incidents.filter(i => i.outcome === "failed").length;

      const healTimes = incidents
        .filter(i => i.durationMs && i.outcome === "healed")
        .map(i => i.durationMs);
      const avg = healTimes.length
        ? Math.round(healTimes.reduce((a, b) => a + b, 0) / healTimes.length / 1000)
        : null;

      setStats({ total, healed, manual, failed, avgHealTime: avg });
    }
  }

  useEffect(() => { fetchStats(); }, []);

  useSocket({
    "incident:new":    () => setStats(s => ({ ...s, total: s.total + 1 })),
    "incident:healed": () => { fetchStats(); },
    "incident:failed": () => { fetchStats(); },
  });

  const successRate = stats.total > 0
    ? Math.round((stats.healed / stats.total) * 100)
    : null;

  return (
    <div className="px-6 py-2.5 border-b border-border bg-card/20 flex items-center gap-3 overflow-x-auto flex-shrink-0">
      <StatCard
        icon={Activity}
        label="Total Incidents"
        value={stats.total}
        colorClass="text-foreground"
        bgClass="bg-secondary"
      />
      <StatCard
        icon={CheckCircle2}
        label="Auto-Healed"
        value={stats.healed}
        colorClass="text-emerald-400"
        bgClass="bg-emerald-500/10"
      />
      <StatCard
        icon={UserCheck}
        label="Human-Approved"
        value={stats.manual}
        colorClass="text-amber-400"
        bgClass="bg-amber-500/10"
      />
      <StatCard
        icon={Clock}
        label="Avg Heal Time"
        value={stats.avgHealTime ? `${stats.avgHealTime}s` : "—"}
        colorClass="text-sky-400"
        bgClass="bg-sky-500/10"
      />
      <StatCard
        icon={TrendingUp}
        label="Success Rate"
        value={successRate !== null ? `${successRate}%` : "—"}
        colorClass={successRate >= 80 ? "text-emerald-400" : "text-amber-400"}
        bgClass={successRate >= 80 ? "bg-emerald-500/10" : "bg-amber-500/10"}
      />
    </div>
  );
}
