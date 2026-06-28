import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend } from "recharts";
import { api } from "../../lib/api";
import { Spinner } from "../ui";

function buildChartData(incidents) {
  const days = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    days[key] = { date: key, healed: 0, failed: 0, manual: 0 };
  }
  incidents.forEach(inc => {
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
  return (
    <div className="bg-surface-50 border border-white/10 rounded-xl px-3 py-2.5 text-xs shadow-xl">
      <div className="font-medium text-white mb-1.5">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.fill }} />
          <span className="text-white/50">{p.name}:</span>
          <span className="text-white font-medium">{p.value}</span>
        </div>
      ))}
    </div>
  );
};

export function IncidentTimeline({ onDataLoad }) {
  const [data,    setData]    = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/api/incidents?limit=200")
      .then(r => {
        const chart = buildChartData(r.data.incidents || []);
        setData(chart);
        onDataLoad?.(r.data.incidents || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="h-40 flex items-center justify-center">
      <Spinner size={5} />
    </div>
  );

  const total = data.reduce((a, d) => a + d.healed + d.manual + d.failed, 0);
  if (total === 0) return (
    <div className="h-40 flex items-center justify-center text-sm text-white/25">
      No incidents yet — trigger a crash to see the timeline
    </div>
  );

  return (
    <div className="px-6 py-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Incident Timeline</h3>
          <p className="text-xs text-white/35 mt-0.5">Last 7 days</p>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-green-500 inline-block" /> Auto-healed</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-yellow-500 inline-block" /> Human-approved</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-500 inline-block" /> Failed</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={data} barSize={24} barGap={4}>
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: "rgba(255,255,255,0.35)" }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "rgba(255,255,255,0.25)" }} axisLine={false} tickLine={false} width={24} />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
          <Bar dataKey="healed" name="Auto-healed"    stackId="a" fill="#22C55E" radius={[0,0,0,0]} />
          <Bar dataKey="manual" name="Human-approved" stackId="a" fill="#EAB308" radius={[0,0,0,0]} />
          <Bar dataKey="failed" name="Failed"         stackId="a" fill="#EF4444" radius={[4,4,0,0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
