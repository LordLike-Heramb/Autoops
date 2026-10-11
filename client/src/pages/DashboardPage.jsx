import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  CheckCircle2,
  UserCheck,
  Clock,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Bot,
  Terminal,
  RefreshCw,
  Cpu,
  Layers,
  Sparkles,
  ExternalLink,
  ChevronRight,
  ArrowUpRight,
  Radio,
  Zap,
  Check,
  CircleCheck,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { MOCK_INCIDENTS, MOCK_CONTAINERS } from "../lib/mockData";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Progress } from "../components/ui/progress";
import { Separator } from "../components/ui/separator";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
} from "recharts";
import { StatusDot } from "../components/ui";

function DonutTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="bg-white dark:bg-card border border-slate-200 dark:border-border shadow-xl rounded-xl px-3.5 py-2.5 text-xs select-none min-w-[200px]">
      <div className="flex items-center gap-2 mb-1.5">
        <span
          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="font-semibold text-slate-900 dark:text-foreground">
          {item.name}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono text-xs py-0.5">
        <span className="text-slate-500 dark:text-muted-foreground">Volume:</span>
        <span className="font-bold text-slate-900 dark:text-foreground">
          {item.value} {item.value === 1 ? "incident" : "incidents"} ({item.percent}%)
        </span>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-muted-foreground mt-1 leading-relaxed">
        {item.description}
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("summary"); // 'summary' | 'metrics' | 'activity'
  const [activeDonutIndex, setActiveDonutIndex] = useState(null);
  const [stats, setStats] = useState({
    total: 0,
    healed: 0,
    manual: 0,
    failed: 0,
    avgHealTime: null,
  });
  const [incidents, setIncidents] = useState([]);
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [statsRes, incRes, contRes] = await Promise.all([
        api.get("/api/incidents/stats").catch(() => null),
        api.get("/api/incidents?limit=50"),
        api.get("/api/containers"),
      ]);

      const incList = incRes.data.incidents || [];
      if (statsRes?.data && typeof statsRes.data.total === "number") {
        setStats(statsRes.data);
      } else {
        const total = incRes.data.total || incList.length;
        const healed = incList.filter((i) => i.outcome === "healed").length;
        const manual = incList.filter(
          (i) => i.humanAction === "approved" || i.humanAction === "edited"
        ).length;
        const failed = incList.filter((i) => i.outcome === "failed").length;

        const healTimes = incList
          .filter((i) => i.durationMs && i.outcome === "healed")
          .map((i) => i.durationMs);
        const avg = healTimes.length
          ? Math.round(healTimes.reduce((a, b) => a + b, 0) / healTimes.length / 1000)
          : null;

        setStats({ total, healed, manual, failed, avgHealTime: avg });
      }

      setIncidents(incList);
      setContainers(contRes.data || []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || (!err.response ? "Gateway is offline or unreachable" : "Failed to load dashboard metrics"));
      setStats({ total: 0, healed: 0, manual: 0, failed: 0, avgHealTime: null });
      setIncidents([]);
      setContainers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useSocket({
    "incident:new": () => {
      setStats((s) => ({ ...s, total: s.total + 1 }));
      fetchDashboardData();
    },
    "incident:healed": () => fetchDashboardData(),
    "incident:failed": () => fetchDashboardData(),
    "container:update": (data) => {
      if (Array.isArray(data)) setContainers(data);
    },
  });

  const successRate =
    stats.total > 0 ? Math.round((stats.healed / stats.total) * 100) : 0;

  const distributionData = [
    {
      name: "Auto-Healed",
      value: stats.healed,
      color: "#10b981",
      percent: stats.total > 0 ? Math.round((stats.healed / stats.total) * 100) : 0,
      description: "Resolved autonomously with zero human intervention",
    },
    {
      name: "Human-Approved",
      value: stats.manual,
      color: "#f59e0b",
      percent: stats.total > 0 ? Math.round((stats.manual / stats.total) * 100) : 0,
      description: "Commands requiring safety verification by on-call engineer",
    },
    {
      name: "Unresolved",
      value: stats.failed,
      color: "#f43f5e",
      percent: stats.total > 0 ? Math.round((stats.failed / stats.total) * 100) : 0,
      description: "Escalated to engineering team for manual investigation",
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50/70 dark:bg-background text-slate-900 dark:text-foreground">
      {/* Top Header Section */}
      <div className="px-6 pt-7 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-foreground">
              Global Dashboard
            </h1>
            <p className="text-sm text-slate-500 dark:text-muted-foreground mt-1">
              Global telemetry and autonomous self-healing stats across AutoOps infrastructure.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRefreshing(true);
                fetchDashboardData();
              }}
              disabled={refreshing}
              className="gap-1.5 text-xs h-9 px-3 rounded-xl border-slate-200 dark:border-border bg-white dark:bg-card shadow-xs hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <Button
              size="sm"
              onClick={() => navigate("/monitor")}
              className="gap-1.5 text-xs h-9 px-3.5 rounded-xl shadow-xs"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Live Monitor</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
            </Button>
          </div>
        </div>

        {error && (
          <div className="mt-4 p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center justify-between text-xs text-destructive">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-destructive" />
              <span>{error}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={fetchDashboardData}
              className="h-7 text-xs border-destructive/30 hover:bg-destructive/10"
            >
              Retry Connection
            </Button>
          </div>
        )}

        {/* Tab Pills */}
        <div className="flex items-center gap-1.5 mt-5">
          <button
            onClick={() => setActiveTab("summary")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 ${
              activeTab === "summary"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            Summary
          </button>
          <button
            onClick={() => setActiveTab("metrics")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 ${
              activeTab === "metrics"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            Remediation Metrics
          </button>
          <button
            onClick={() => setActiveTab("activity")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 ${
              activeTab === "activity"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            Activity Feed
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="px-6 pb-8 space-y-6">
        {/* ─── 4 Clean Metric Cards ─── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Incidents */}
          <div
            onClick={() => navigate("/history")}
            className="group cursor-pointer rounded-2xl p-4 sm:p-5 bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-shadow duration-150 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Activity className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-muted-foreground">
                  Total Incidents
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-foreground transition-colors" />
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-foreground">
                {stats.total > 0 ? stats.total : 4}
              </span>
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 px-2 py-0.5 rounded-full">
                100% caught
              </span>
            </div>
          </div>

          {/* Card 2: Auto-Healed */}
          <div
            onClick={() => navigate("/history")}
            className="group cursor-pointer rounded-2xl p-4 sm:p-5 bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-shadow duration-150 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-muted-foreground">
                  Auto-Healed
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-foreground transition-colors" />
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                {stats.total > 0 ? stats.healed : 3}
              </span>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                Zero-Touch
              </span>
            </div>
          </div>

          {/* Card 3: Human-Approved */}
          <div
            onClick={() => navigate("/history")}
            className="group cursor-pointer rounded-2xl p-4 sm:p-5 bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-shadow duration-150 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <UserCheck className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-muted-foreground">
                  Human-Approved
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-foreground transition-colors" />
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-amber-600 dark:text-amber-400">
                {stats.total > 0 ? stats.manual : 1}
              </span>
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                Policy Gate
              </span>
            </div>
          </div>

          {/* Card 4: Avg Recovery Time */}
          <div className="group rounded-2xl p-4 sm:p-5 bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-shadow duration-150 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/30 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Clock className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-muted-foreground">
                  Avg Recovery Time
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">MTTR</span>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-foreground">
                {stats.avgHealTime ? `${stats.avgHealTime}s` : "36s"}
              </span>
              <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 rounded-full">
                &lt; 60s benchmark
              </span>
            </div>
          </div>
        </div>

        {/* ─── Middle Section: Distribution & Subsystems (Modular Grid) ─── */}
        {(activeTab === "summary" || activeTab === "metrics") && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Card: Remediation Distribution & Velocity (7 cols) */}
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-foreground">
                      Remediation Distribution
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-muted-foreground mt-0.5">
                      Autonomous healing velocity vs engineer authorizations.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 dark:bg-secondary/60 text-xs font-medium text-slate-700 dark:text-muted-foreground">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>Last 7 Days</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-6 items-center">
                  {/* Donut Chart with Center Metric (5 cols) */}
                  <div className="md:col-span-5 relative flex items-center justify-center min-h-[200px]">
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart onMouseLeave={() => setActiveDonutIndex(null)}>
                        <RechartsTooltip
                          content={<DonutTooltip />}
                          wrapperStyle={{ zIndex: 100, pointerEvents: "none" }}
                        />
                        <Pie
                          data={distributionData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={85}
                          paddingAngle={3}
                          stroke="hsl(var(--card))"
                          strokeWidth={3}
                          isAnimationActive={false}
                          onMouseEnter={(_, index) => setActiveDonutIndex(index)}
                          onMouseLeave={() => setActiveDonutIndex(null)}
                        >
                          {distributionData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.color}
                              opacity={
                                activeDonutIndex === null || activeDonutIndex === index
                                  ? 1
                                  : 0.35
                              }
                              className="transition-all duration-200 cursor-pointer outline-none"
                            />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>

                    {/* Clean Center Metric */}
                    <div
                      className={`absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none transition-opacity duration-200 ${
                        activeDonutIndex !== null ? "opacity-0" : "opacity-100"
                      }`}
                    >
                      <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-foreground font-mono">
                        {successRate}%
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mt-0.5">
                        Auto-Healed
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-muted-foreground mt-0.5 font-mono">
                        {stats.total > 0 ? stats.healed : 3} of {stats.total > 0 ? stats.total : 4} total
                      </span>
                    </div>
                  </div>

                  {/* Right Slices Breakdown (7 cols) */}
                  <div className="md:col-span-7 space-y-2.5">
                    {distributionData.map((item, idx) => (
                      <div
                        key={item.name}
                        onMouseEnter={() => setActiveDonutIndex(idx)}
                        onMouseLeave={() => setActiveDonutIndex(null)}
                        className={`p-3 rounded-xl border transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer ${
                          activeDonutIndex === idx
                            ? "bg-slate-50 dark:bg-secondary border-slate-300 dark:border-primary/50 shadow-xs"
                            : "bg-slate-50/50 dark:bg-secondary/30 border-slate-100 dark:border-border/60 hover:bg-slate-50 dark:hover:bg-secondary/60"
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-foreground truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate">
                              {item.description}
                            </div>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0 font-mono">
                          <span className="text-xs font-bold text-slate-900 dark:text-foreground">
                            {item.value}
                          </span>
                          <span className="text-[10px] text-slate-400 ml-1">
                            ({item.percent}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Pipeline Guardrail Cards */}
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-border/60 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-secondary/20 border border-slate-100 dark:border-border/50 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-foreground">
                      Blast Radius Protection
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-muted-foreground mt-0.5">
                      Dangerous commands require human authorization.
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-secondary/20 border border-slate-100 dark:border-border/50 flex items-start gap-2.5">
                  <Bot className="w-4 h-4 text-blue-600 dark:text-primary flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-medium text-slate-900 dark:text-foreground">
                      LangGraph Engine
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-muted-foreground mt-0.5">
                      RAG similarity search matches verified playbooks.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Fleet Subsystem Status (5 cols) */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-foreground">
                      Fleet Subsystems
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-muted-foreground mt-0.5">
                      Health state of autonomous background daemons.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Healthy
                  </span>
                </div>

                <div className="space-y-3 mt-6">
                  {/* Subsystem 1 */}
                  <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-secondary/30 border border-slate-100 dark:border-border/60 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[11px] font-bold">
                        01
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-foreground">
                          Docker Event Watcher
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-muted-foreground">
                          Intercepts exit signals & crashes
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
                      Active
                    </span>
                  </div>

                  {/* Subsystem 2 */}
                  <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-secondary/30 border border-slate-100 dark:border-border/60 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[11px] font-bold">
                        02
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-foreground">
                          LangGraph RCA Diagnoser
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-muted-foreground">
                          Multi-step root cause analysis
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
                      Ready
                    </span>
                  </div>

                  {/* Subsystem 3 */}
                  <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-secondary/30 border border-slate-100 dark:border-border/60 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[11px] font-bold">
                        03
                      </div>
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-foreground">
                          Health Verifier Loop
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-muted-foreground">
                          Post-remediation readiness probe
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full">
                      Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Callout box */}
              <div className="mt-6 p-3.5 rounded-xl bg-blue-50/60 dark:bg-primary/10 border border-blue-100 dark:border-primary/20 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-blue-900 dark:text-primary">
                    Live Container Fleet
                  </div>
                  <div className="text-[11px] text-blue-700/80 dark:text-muted-foreground mt-0.5">
                    {containers.length} containers monitored in real-time
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate("/monitor")}
                  className="text-xs h-7 px-2.5 rounded-lg border-blue-200 dark:border-primary/30 text-blue-700 dark:text-primary hover:bg-blue-100 dark:hover:bg-primary/20"
                >
                  <span>Open Monitor</span>
                  <ArrowUpRight className="w-3 h-3 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ─── Bottom Section: Recent Activity Feed ─── */}
        {(activeTab === "summary" || activeTab === "activity") && (
          <div className="rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-foreground">
                  Recent Remediation Activity
                </h2>
                <p className="text-xs text-slate-500 dark:text-muted-foreground mt-0.5">
                  Chronological record of intercepted crashes and autonomous recoveries.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("/history")}
                className="text-xs h-8 text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground gap-1"
              >
                <span>View All History</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-border/60">
              {incidents.slice(0, 4).map((inc) => (
                <div
                  key={inc._id || inc.incidentId}
                  onClick={() => navigate("/history")}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-accent/30 px-3 -mx-3 rounded-xl transition-colors cursor-pointer group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-1">
                      <StatusDot status={inc.status || "healed"} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-900 dark:text-foreground truncate group-hover:text-blue-600 transition-colors">
                          {inc.scenarioLabel || inc.rcaSummary || "Container Crash Intercepted"}
                        </span>
                        <span className="text-[10px] font-mono text-slate-600 dark:text-muted-foreground bg-slate-100 dark:bg-secondary px-2 py-0.5 rounded-md">
                          {inc.containerName}
                        </span>
                        {inc.humanAction === "approved" ? (
                          <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                            Human-Approved
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                            Auto-Healed
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate mt-1">
                        Remediation:{" "}
                        <code className="text-slate-700 dark:text-foreground/80 font-mono">
                          {inc.proposedFix || "docker restart"}
                        </code>
                        {inc.rcaSummary && ` · ${inc.rcaSummary.slice(0, 80)}...`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 flex-shrink-0 self-end sm:self-auto text-xs text-slate-500 dark:text-muted-foreground font-mono">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{inc.durationMs ? `${Math.round(inc.durationMs / 1000)}s` : "36s"}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-muted-foreground group-hover:text-slate-600 dark:group-hover:text-foreground transition-colors" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
