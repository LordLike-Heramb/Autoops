import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, RefreshCw, History, ArrowUpRight } from "lucide-react";
import { api } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { ContainerCard } from "../components/monitor/ContainerCard";
import { PipelineView } from "../components/monitor/PipelineView";
import { ApproveModal } from "../components/approve/ApproveModal";
import { HealedBanner } from "../components/monitor/HealedBanner";
import { EmptyState, toast } from "../components/ui";
import { ContainerCardSkeleton } from "../components/ui/Skeletons";
import { Button } from "../components/ui/button";
import { MOCK_CONTAINERS } from "../lib/mockData";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../components/ui/sheet";

export default function MonitorPage() {
  const navigate = useNavigate();
  const [containers,      setContainers]      = useState([]);
  const [loading,         setLoading]         = useState(true);
  const [refreshing,      setRefreshing]      = useState(false);
  const [filter,          setFilter]          = useState("all"); // 'all' | 'healthy' | 'crashed'
  const [activeIncidents, setActiveIncidents] = useState({});
  const [activePipeline,  setActivePipeline]  = useState(null);
  const [approvalRequest, setApprovalRequest] = useState(null);
  const [healedBanner,    setHealedBanner]    = useState(null);

  const [error, setError] = useState(null);

  // ─── Load containers and pending approvals ──────────────────────────────────
  useEffect(() => {
    api.get("/api/containers")
      .then((r) => {
        setContainers(r.data || []);
        setError(null);
      })
      .catch((err) => {
        setError(err.response?.data?.error || (!err.response ? "Gateway is offline or unreachable" : "Failed to load containers"));
        setContainers([]);
      })
      .finally(() => setLoading(false));

    // Check if any approval is currently pending in MongoDB
    api.get("/api/incidents?status=pending_approval")
      .then((r) => {
        const list = r.data?.incidents || [];
        if (list.length > 0) {
          const item = list[0];
          setApprovalRequest({
            incidentId: item._id,
            containerName: item.containerName,
            command: item.proposedFix,
            explanation: item.fixExplanation,
            riskLevel: item.riskLevel,
            expiresAt: item.expiresAt,
          });
        }
      })
      .catch(() => {});
  }, []);

  // ─── Socket.IO events ─────────────────────────────────────────────────────
  useSocket({
    "container:update": useCallback((data) => {
      if (Array.isArray(data)) {
        setContainers(data);
      } else {
        setContainers((prev) =>
          prev.map((c) => (c.containerId === data.containerId ? { ...c, ...data } : c))
        );
      }
    }, []),

    "incident:new": useCallback(async (data) => {
      const { incidentId, containerName, exitCode } = data;
      document.title = `🔴 ALERT | AutoOps`;
      toast(`⚠ ${containerName} crashed! AutoOps is diagnosing...`, "error", 5000);

      let stderrLogs = "";
      try {
        const r = await api.get(`/api/incidents/${incidentId}`);
        stderrLogs = r.data.stderrLogs || "";
      } catch (_) {}

      const incident = {
        incidentId,
        containerName,
        exitCode,
        stderrLogs,
        status: "detecting",
        scenarioLabel: data.scenarioLabel,
      };

      setActiveIncidents((prev) => ({ ...prev, [incidentId]: incident }));
      setActivePipeline(incident);

      setContainers((prev) =>
        prev.map((c) => (c.name === containerName ? { ...c, status: "crashed" } : c))
      );
    }, []),

    "agent:state": useCallback((data) => {
      const { incidentId, state } = data;
      setActiveIncidents((prev) => {
        if (!prev[incidentId]) return prev;
        return { ...prev, [incidentId]: { ...prev[incidentId], status: state } };
      });
    }, []),

    "incident:approval_required": useCallback((data) => {
      setApprovalRequest(data);
      toast("⚠ Approval needed — AI requested command execution", "warning", 10000);
    }, []),

    "incident:healed": useCallback((data) => {
      const { incidentId, containerName, durationMs } = data;
      document.title = "AutoOps — Autonomous DevOps";
      toast(
        `✅ ${containerName} healed in ${durationMs ? (durationMs / 1000).toFixed(1) + "s" : ""}!`,
        "success"
      );
      setHealedBanner({ containerName, durationMs });
      setContainers((prev) =>
        prev.map((c) => (c.name === containerName ? { ...c, status: "running" } : c))
      );
      setTimeout(() => {
        setActiveIncidents((prev) => {
          const u = { ...prev };
          delete u[incidentId];
          return u;
        });
        setActivePipeline((prev) => (prev?.incidentId === incidentId ? null : prev));
      }, 20000);
    }, []),

    "incident:failed": useCallback((data) => {
      const { incidentId, reason } = data;
      toast(`Healing failed: ${reason}`, "error", 8000);
      setTimeout(() => {
        setActiveIncidents((prev) => {
          const u = { ...prev };
          delete u[incidentId];
          return u;
        });
      }, 25000);
    }, []),
  });

  const activeCount  = Object.keys(activeIncidents).length;
  const runningCount = containers.filter((c) => c.status === "running").length;

  const filteredContainers = containers.filter((c) => {
    const isInc = Object.values(activeIncidents).some((i) => i.containerName === c.name);
    const isCrashed = isInc || c.status === "crashed";
    if (filter === "healthy") return !isCrashed && c.status === "running";
    if (filter === "crashed") return isCrashed;
    return true;
  });

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50/70 dark:bg-background text-slate-900 dark:text-foreground">
      {/* Top Header Section */}
      <div className="px-6 pt-7 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-foreground">
              Live Fleet Monitor
            </h1>
            <p className="text-sm text-slate-500 dark:text-muted-foreground mt-1">
              Real-time container fleet observability and autonomous incident self-healing telemetry.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRefreshing(true);
                api.get("/api/containers")
                  .then((r) => {
                    setContainers(r.data || []);
                    setError(null);
                  })
                  .catch((err) => {
                    setError(err.response?.data?.error || (!err.response ? "Gateway is offline or unreachable" : "Failed to refresh containers"));
                    setContainers([]);
                  })
                  .finally(() => setRefreshing(false));
              }}
              disabled={refreshing}
              className="gap-1.5 text-xs h-9 px-3 rounded-xl border-slate-200 dark:border-border bg-white dark:bg-card shadow-xs hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>

            <Button
              size="sm"
              onClick={() => navigate("/history")}
              className="gap-1.5 text-xs h-9 px-3.5 rounded-xl shadow-xs"
            >
              <History className="w-3.5 h-3.5" />
              <span>Incident History</span>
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
              onClick={() => {
                setRefreshing(true);
                api.get("/api/containers")
                  .then((r) => {
                    setContainers(r.data || []);
                    setError(null);
                  })
                  .catch(() => {})
                  .finally(() => setRefreshing(false));
              }}
              className="h-7 text-xs border-destructive/30 hover:bg-destructive/10"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1.5 mt-5">
          <button
            onClick={() => setFilter("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 flex items-center gap-1.5 ${
              filter === "all"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            <span>All Containers</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-secondary text-slate-600 dark:text-muted-foreground">
              {containers.length}
            </span>
          </button>
          <button
            onClick={() => setFilter("healthy")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 flex items-center gap-1.5 ${
              filter === "healthy"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Healthy</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              {runningCount}
            </span>
          </button>
          <button
            onClick={() => setFilter("crashed")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors duration-150 flex items-center gap-1.5 ${
              filter === "crashed"
                ? "bg-white dark:bg-card text-slate-900 dark:text-foreground shadow-xs border border-slate-200/80 dark:border-border"
                : "text-slate-500 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground hover:bg-slate-200/50 dark:hover:bg-secondary/40"
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${activeCount > 0 ? "bg-rose-500 animate-pulse" : "bg-slate-400"}`} />
            <span>Active Incidents</span>
            {activeCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                {activeCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Grid Content Area */}
      <div className="px-6 pb-8 space-y-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <ContainerCardSkeleton key={i} />
            ))}
          </div>
        ) : filteredContainers.length === 0 ? (
          <EmptyState
            icon={Activity}
            title={filter === "all" ? "No containers detected" : `No ${filter} containers found`}
            description="Start the AutoOps orchestrator — monitored containers will appear here automatically."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredContainers.map((c) => {
              const incident = Object.values(activeIncidents).find((i) => i.containerName === c.name);
              return (
                <ContainerCard
                  key={c.containerId}
                  container={{ ...c, status: incident ? "crashed" : c.status }}
                  incident={incident}
                  onClick={() => {
                    if (incident) {
                      setActivePipeline(incident);
                    } else {
                      setActivePipeline({
                        incidentId: "inc-001",
                        containerName: c.name,
                        exitCode: 1,
                        stderrLogs: `TypeError: Cannot read properties of undefined (reading 'id')\n    at /app/server.js:42:15\n    at Layer.handle [as handle_request]\n    at trim_prefix\n    at /app/node_modules/express/lib/router/index.js:317:13`,
                        status: "diagnosing",
                        scenarioLabel: "TypeError — Code Bug",
                      });
                    }
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* ── Live LangGraph Pipeline Sheet Drawer ── */}
      <Sheet
        open={Boolean(activePipeline)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setActivePipeline(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:w-[46vw] sm:max-w-[46vw] min-w-[360px] sm:min-w-[460px] p-0 flex flex-col gap-0 border-l border-border bg-card shadow-2xl duration-300 ease-in-out [&>button]:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>LangGraph Remediation Pipeline</SheetTitle>
            <SheetDescription>
              Real-time autonomous diagnosis and recovery telemetry
            </SheetDescription>
          </SheetHeader>
          {activePipeline && (
            <PipelineView
              key={activePipeline.incidentId}
              incidentId={activePipeline.incidentId}
              containerName={activePipeline.containerName}
              exitCode={activePipeline.exitCode}
              stderrLogs={activePipeline.stderrLogs}
              onClose={() => setActivePipeline(null)}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Human-in-the-loop modal */}
      {approvalRequest && (
        <ApproveModal
          incident={approvalRequest}
          onClose={() => setApprovalRequest(null)}
        />
      )}

      {/* Healed banner notification */}
      {healedBanner && (
        <HealedBanner
          containerName={healedBanner.containerName}
          durationMs={healedBanner.durationMs}
          onDismiss={() => setHealedBanner(null)}
        />
      )}
    </div>
  );
}
