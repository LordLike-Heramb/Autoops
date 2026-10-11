import { useEffect, useState } from "react";
import {
  X,
  Terminal,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  User,
  Download,
  FileCode2,
} from "lucide-react";
import { api } from "../../lib/api";
import { Badge, statusToBadge, Spinner } from "../ui";
import { MOCK_INCIDENTS } from "../../lib/mockData";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { Separator } from "../ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../ui/sheet";

export function IncidentDrawer({ incidentId, open, onClose }) {
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isOpen = open !== undefined ? open : Boolean(incidentId);

  useEffect(() => {
    if (incidentId) {
      setLoading(true);
      setError(null);
      api
        .get(`/api/incidents/${incidentId}`)
        .then((r) => setIncident(r.data))
        .catch((err) => {
          setError(err.response?.data?.error || (!err.response ? "Gateway is offline or unreachable" : "Failed to load incident audit record"));
          setIncident(null);
        })
        .finally(() => setLoading(false));
    }
  }, [incidentId]);

  return (
    <Sheet open={isOpen} onOpenChange={(val) => { if (!val) onClose?.(); }}>
      <SheetContent
        side="right"
        className="w-full sm:w-[46vw] sm:max-w-[46vw] min-w-[360px] sm:min-w-[460px] p-0 flex flex-col gap-0 border-l border-border bg-card shadow-2xl duration-300 ease-in-out [&>button]:hidden"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Incident Audit Record</SheetTitle>
          <SheetDescription>
            Autonomous remediation report and LangGraph timeline
          </SheetDescription>
        </SheetHeader>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0 bg-card/80 backdrop-blur-xs">
          <div>
            <div className="text-sm font-semibold tracking-tight text-foreground">
              Incident Audit Record
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Autonomous diagnosis, remediation & validation
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (!incident) return;
                const w = window.open("", "_blank");
                w.document.write(`<!DOCTYPE html><html><head><title>Incident Report — ${incident.containerName}</title>
<style>body{font-family:Arial,sans-serif;padding:40px;color:#1a1a2e;max-width:700px;margin:0 auto}
h1{color:#2563eb;border-bottom:2px solid #2563eb;padding-bottom:8px}
h3{color:#374151;margin-top:24px}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
.meta-item{background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e5e7eb}
.meta-label{font-size:11px;color:#9ca3af;text-transform:uppercase;letter-spacing:.05em}
.meta-value{font-size:14px;font-weight:500;margin-top:4px}
.rca{background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px;margin:12px 0}
.cmd{background:#1e293b;color:#e2e8f0;font-family:monospace;padding:12px 16px;border-radius:8px;font-size:13px;margin:8px 0}
.badge{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:500}
.green{background:#dcfce7;color:#166534}.red{background:#fee2e2;color:#991b1b}.yellow{background:#fef3c7;color:#92400e}
.footer{margin-top:40px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af}
</style></head><body>
<h1>AutoOps Incident Report</h1>
<div class="meta">
  <div class="meta-item"><div class="meta-label">Container</div><div class="meta-value">${incident.containerName}</div></div>
  <div class="meta-item"><div class="meta-label">Exit Code</div><div class="meta-value">${incident.exitCode ?? "—"}</div></div>
  <div class="meta-item"><div class="meta-label">Crashed At</div><div class="meta-value">${new Date(incident.crashedAt).toLocaleString()}</div></div>
  <div class="meta-item"><div class="meta-label">Heal Time</div><div class="meta-value">${incident.durationMs ? (incident.durationMs/1000).toFixed(1)+"s" : "—"}</div></div>
  <div class="meta-item"><div class="meta-label">Outcome</div><div class="meta-value">${incident.outcome ?? "—"}</div></div>
  <div class="meta-item"><div class="meta-label">Human Action</div><div class="meta-value">${incident.humanAction ?? "auto"}</div></div>
</div>
${incident.rcaSummary ? `<h3>🧠 Root Cause Analysis</h3><div class="rca">${incident.rcaSummary}</div>` : ""}
${incident.proposedFix ? `<h3>🔧 Fix Applied</h3><div class="cmd">${incident.editedCommand || incident.proposedFix}</div>
<p>${incident.fixExplanation || ""}</p>
<span class="badge ${incident.riskLevel === "LOW" ? "green" : "yellow"}">${incident.riskLevel || ""} risk</span>` : ""}
${incident.stderrLogs ? `<h3>📄 Crash Logs</h3><pre style="background:#f8fafc;padding:12px;border-radius:8px;font-size:11px;overflow:auto;border:1px solid #e5e7eb">${incident.stderrLogs.slice(-1000)}</pre>` : ""}
<div class="footer">Generated by AutoOps · Self-Healing Autonomous Operations · ${new Date().toLocaleString()}</div>
</body></html>`);
                w.document.close();
                setTimeout(() => w.print(), 500);
              }}
              className="h-7 text-xs gap-1.5 px-2.5 border-border"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </Button>
            <Button
              variant="ghost"
              size="iconSm"
              onClick={onClose}
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center flex-1">
            <Spinner size={6} />
          </div>
        ) : !incident ? (
          <div className="flex flex-col items-center justify-center flex-1 text-xs text-muted-foreground p-6 text-center gap-2">
            <span>{error || "Incident record not found"}</span>
          </div>
        ) : (
          <ScrollArea className="flex-1 px-6 py-5">
            <div className="space-y-5">
              {/* Header info */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-foreground">
                    {incident.containerName}
                  </span>
                  {(() => {
                    const b = statusToBadge(incident.status);
                    return <Badge variant={b.variant}>{b.label}</Badge>;
                  })()}
                </div>

                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-mono">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(incident.crashedAt).toLocaleString("en-IN")}
                  </span>
                  <span className="flex items-center gap-1">
                    Exit:
                    <code className="text-foreground bg-secondary/80 px-1.5 py-0.5 rounded border border-border/60 font-mono">
                      {incident.exitCode ?? "—"}
                    </code>
                  </span>
                </div>

                {incident.durationMs && (
                  <div className="text-xs text-emerald-400 font-medium flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Healed in{" "}
                    {(incident.durationMs / 1000).toFixed(1)}s
                  </div>
                )}
              </div>

              <Separator />

              {/* Root Cause Analysis section */}
              {incident.rcaSummary && (
                <section className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Root Cause Diagnosis
                  </label>
                  <div className="text-xs text-foreground/90 leading-relaxed bg-secondary/30 rounded-lg p-3.5 border border-border/70">
                    {incident.rcaSummary}
                  </div>
                </section>
              )}

              {/* Proposed Fix section */}
              {incident.proposedFix && (
                <section className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Remediation Action
                  </label>
                  <div className="flex items-center gap-2 p-2.5 bg-black/40 border border-border/80 rounded-lg font-mono text-xs">
                    <Terminal className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <code className="text-foreground break-all">
                      {incident.editedCommand || incident.proposedFix}
                    </code>
                  </div>
                  {incident.fixExplanation && (
                    <p className="text-xs text-muted-foreground leading-relaxed pt-1">
                      {incident.fixExplanation}
                    </p>
                  )}
                  <div className="flex items-center gap-3 pt-1">
                    {incident.riskLevel && (
                      <Badge
                        variant={
                          incident.riskLevel === "LOW" ? "success" : "warning"
                        }
                        className="text-[10px]"
                      >
                        {incident.riskLevel} risk
                      </Badge>
                    )}
                    {incident.humanAction && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground font-medium">
                        <User className="w-3 h-3" />
                        {incident.humanAction === "auto" && "Auto-approved"}
                        {incident.humanAction === "approved" && "SRE approved"}
                        {incident.humanAction === "edited" &&
                          "SRE edited & approved"}
                        {incident.humanAction === "rejected" && "SRE rejected"}
                      </span>
                    )}
                  </div>
                </section>
              )}

              {/* Agent Timeline section */}
              {incident.agentStates?.length > 0 && (
                <section className="space-y-2">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    LangGraph Agent Stepper
                  </label>
                  <div className="space-y-2 bg-secondary/20 p-3 rounded-lg border border-border/60">
                    {incident.agentStates.map((s, i) => (
                      <div key={i} className="flex items-start gap-2.5 text-xs">
                        <div className="flex-shrink-0 mt-0.5">
                          {s.state === "REPORTING_SUCCESS" ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : s.state === "ERROR_HANDLING" ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <div className="w-3.5 h-3.5 rounded-full border border-border flex items-center justify-center">
                              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              {s.state}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {s.timestamp
                                ? new Date(s.timestamp).toLocaleTimeString(
                                    "en-IN"
                                  )
                                : ""}
                            </span>
                          </div>
                          {s.message && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                              {s.message}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Stderr logs section */}
              {incident.stderrLogs && (
                <section className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Crash Logs (stderr)
                  </label>
                  <pre className="text-[11px] text-foreground/80 font-mono bg-black/40 rounded-lg p-3 overflow-x-auto border border-border/80 max-h-52 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                    {incident.stderrLogs}
                  </pre>
                </section>
              )}
            </div>
          </ScrollArea>
        )}
      </SheetContent>
    </Sheet>
  );
}

