import { useState, useEffect } from "react";
import { Activity, CheckCircle, User, Clock, TrendingUp } from "lucide-react";
import { api } from "../../lib/api";
import { useSocket } from "../../hooks/useSocket";

function StatCard({ icon: Icon, label, value, sub, color = "white" }) {
  const colors = {
    white:  "text-white",
    green:  "text-green-400",
    blue:   "text-brand-400",
    yellow: "text-yellow-400",
    red:    "text-red-400",
  };
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white/[0.03] border border-white/[0.06] rounded-xl">
      <div className={`${colors[color]} flex-shrink-0`}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <div className={`text-lg font-bold leading-none ${colors[color]}`}>{value}</div>
        <div className="text-[11px] text-white/35 mt-0.5">{label}</div>
        {sub && <div className="text-[10px] text-white/20 mt-0.5">{sub}</div>}
      </div>
    </div>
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
    } catch (_) {}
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
    <div className="px-6 py-3 border-b border-white/[0.06] bg-surface-100/50 flex items-center gap-3 overflow-x-auto flex-shrink-0">
      <StatCard icon={Activity}     label="Total Incidents"  value={stats.total}                                color="white"  />
      <StatCard icon={CheckCircle}  label="Auto-Healed"      value={stats.healed}                               color="green"  />
      <StatCard icon={User}         label="Human-Approved"   value={stats.manual}                               color="yellow" />
      <StatCard icon={Clock}        label="Avg Heal Time"    value={stats.avgHealTime ? `${stats.avgHealTime}s` : "—"} color="blue" />
      <StatCard icon={TrendingUp}   label="Success Rate"     value={successRate !== null ? `${successRate}%` : "—"} color={successRate >= 80 ? "green" : "yellow"} />
    </div>
  );
}
