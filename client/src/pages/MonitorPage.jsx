import { useState, useEffect, useCallback } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { ContainerCard } from "../components/monitor/ContainerCard";
import { PipelineView } from "../components/monitor/PipelineView";
import { ApproveModal } from "../components/approve/ApproveModal";
import { HealedBanner } from "../components/monitor/HealedBanner";
import { PageHeader, EmptyState, toast } from "../components/ui";
import { ContainerCardSkeleton } from "../components/ui/Skeletons";

export default function MonitorPage() {
  const [containers,      setContainers]      = useState([]);
  const [loading,         setLoading]         = useState(true);
  // Active incidents keyed by incidentId
  const [activeIncidents, setActiveIncidents] = useState({});
  // Which incident's pipeline is currently shown in the side panel
  const [activePipeline,  setActivePipeline]  = useState(null);
  const [approvalRequest, setApprovalRequest] = useState(null);
  const [healedBanner,    setHealedBanner]    = useState(null);

  // ─── Load containers ───────────────────────────────────────────────────────
  useEffect(() => {
    api.get("/api/containers")
      .then(r => setContainers(r.data))
      .catch(() => toast("Could not load containers", "error"))
      .finally(() => setLoading(false));
  }, []);

  // ─── Socket.IO events ─────────────────────────────────────────────────────
  useSocket({

    "container:update": useCallback((data) => {
      if (Array.isArray(data)) {
        setContainers(data);
      } else {
        setContainers(prev =>
          prev.map(c => c.containerId === data.containerId ? { ...c, ...data } : c)
        );
      }
    }, []),

    "incident:new": useCallback(async (data) => {
      const { incidentId, containerName, exitCode } = data;
      document.title = `🔴 ALERT | AutoOps`;
      toast(`⚠ ${containerName} crashed! AutoOps is diagnosing...`, "error", 5000);

      // Fetch stderr logs for the pipeline view
      let stderrLogs = "";
      try {
        const r = await api.get(`/api/incidents/${incidentId}`);
        stderrLogs = r.data.stderrLogs || "";
      } catch (_) {}

      const incident = { incidentId, containerName, exitCode, stderrLogs, status: "detecting", scenarioLabel: data.scenarioLabel };

      setActiveIncidents(prev => ({ ...prev, [incidentId]: incident }));

      // Auto-open the pipeline for this incident
      setActivePipeline(incident);

      // Mark container card as crashed
      setContainers(prev =>
        prev.map(c => c.name === containerName ? { ...c, status: "crashed" } : c)
      );
    }, []),

    "agent:state": useCallback((data) => {
      const { incidentId, state } = data;
      setActiveIncidents(prev => {
        if (!prev[incidentId]) return prev;
        return { ...prev, [incidentId]: { ...prev[incidentId], status: state } };
      });
    }, []),

    "incident:approval_required": useCallback((data) => {
      setApprovalRequest(data);
      toast("⚠ Approval needed — AI wants to run a command", "warning", 10000);
    }, []),

    "incident:healed": useCallback((data) => {
      const { incidentId, containerName, durationMs } = data;
      document.title = "AutoOps — Self-Healing Infrastructure";
      toast(`✅ ${containerName} healed in ${durationMs ? (durationMs/1000).toFixed(1)+"s" : ""}!`, "success");
      setHealedBanner({ containerName, durationMs });
      setContainers(prev =>
        prev.map(c => c.name === containerName ? { ...c, status: "running" } : c)
      );
      // Keep pipeline open for 20s so evaluator can explore nodes
      setTimeout(() => {
        setActiveIncidents(prev => {
          const u = { ...prev }; delete u[incidentId]; return u;
        });
        setActivePipeline(prev => prev?.incidentId === incidentId ? null : prev);
      }, 20000);
    }, []),

    "incident:failed": useCallback((data) => {
      const { incidentId, reason } = data;
      toast(`Healing failed: ${reason}`, "error", 8000);
      setTimeout(() => {
        setActiveIncidents(prev => {
          const u = { ...prev }; delete u[incidentId]; return u;
        });
      }, 25000);
    }, []),
  });

  const activeCount  = Object.keys(activeIncidents).length;
  const runningCount = containers.filter(c => c.status === "running").length;

  return (
    <div className="flex h-full overflow-hidden">

      {/* ── LEFT: Container grid ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <PageHeader
          title="Monitor Infrastructure"
          subtitle={
            loading ? "Loading..." :
            `${containers.length} containers · ${runningCount} running${activeCount > 0 ? ` · ${activeCount} incident${activeCount > 1 ? "s" : ""} active` : ""}`
          }
          actions={
            <button
              onClick={() => api.get("/api/containers").then(r => setContainers(r.data))}
              className="btn-secondary flex items-center gap-1.5 text-sm py-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          }
        />

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(3)].map((_, i) => <ContainerCardSkeleton key={i} />)}
            </div>
          ) : containers.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No containers running"
              description="Run START_AUTOOPS.bat — crashy-demo will appear here automatically"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {containers.map(c => {
                const incident = Object.values(activeIncidents).find(i => i.containerName === c.name);
                return (
                  <ContainerCard
                    key={c.containerId}
                    container={{ ...c, status: incident ? "crashed" : c.status }}
                    incident={incident}
                    onClick={() => {
                      // Clicking a crashed card opens/focuses its pipeline
                      if (incident) setActivePipeline(incident);
                    }}
                  />
                );
              })}
            </div>
          )}

          {/* Hint when pipeline is open */}
          {activePipeline && (
            <div className="mt-4 px-3 py-2.5 bg-brand-600/10 border border-brand-600/20 rounded-xl text-xs text-brand-400 text-center">
              👈 Click any step in the pipeline to see crash logs, AI thinking, and outputs
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT: Pipeline side panel ── */}
      {activePipeline && (
        <div className="w-[420px] flex-shrink-0 flex flex-col overflow-hidden border-l border-white/[0.06]">
          <PipelineView
            key={activePipeline.incidentId}
            incidentId={activePipeline.incidentId}
            containerName={activePipeline.containerName}
            exitCode={activePipeline.exitCode}
            stderrLogs={activePipeline.stderrLogs}
            onClose={() => setActivePipeline(null)}
          />
        </div>
      )}

      {/* Approve/Override modal */}
      {approvalRequest && (
        <ApproveModal
          incident={approvalRequest}
          onClose={() => setApprovalRequest(null)}
        />
      )}

      {/* Healed banner */}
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
