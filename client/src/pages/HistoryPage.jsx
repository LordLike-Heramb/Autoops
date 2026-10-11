import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  History,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  Terminal,
  Clock,
  Activity,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import { api } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { IncidentTimeline } from "../components/incidents/IncidentTimeline";
import {
  EmptyState,
  Spinner,
  Badge,
  statusToBadge,
  StatusDot,
  toast,
} from "../components/ui";
import { IncidentDrawer } from "../components/incidents/IncidentDrawer";
import { MOCK_INCIDENTS } from "../lib/mockData";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "../components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";

export default function HistoryPage() {
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState([]);
  const [allIncidents, setAllIncidents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState(null);

  const LIMIT = 15;

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: LIMIT });
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const r = await api.get(`/api/incidents?${params}`);
      setIncidents(r.data.incidents || []);
      setTotal(r.data.total || 0);
      setPages(r.data.pages || 1);
      setError(null);
    } catch (e) {
      setError(e.response?.data?.error || (!e.response ? "Gateway is offline or unreachable" : "Failed to load incident history"));
      setIncidents([]);
      setTotal(0);
      setPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useSocket({
    "incident:new": useCallback(() => {
      if (page === 1) loadIncidents();
    }, [page, loadIncidents]),
    "incident:healed": useCallback(() => loadIncidents(), [loadIncidents]),
    "incident:failed": useCallback(() => loadIncidents(), [loadIncidents]),
  });

  function handleSearch(e) {
    setSearch(e.target.value);
    setPage(1);
  }

  function handleStatusFilter(val) {
    setStatusFilter(val === "all" ? "" : val);
    setPage(1);
  }

  // Count calculations for each tab
  const dataset = allIncidents;
  const counts = {
    all: dataset.length,
    healed: dataset.filter(
      (i) => i.status === "healed" || i.outcome === "healed"
    ).length,
    failed: dataset.filter(
      (i) => i.status === "failed" || i.outcome === "failed"
    ).length,
    pending_approval: dataset.filter(
      (i) =>
        i.status === "pending_approval" ||
        i.status === "needs_approval" ||
        i.humanAction === "approved"
    ).length,
    diagnosing: dataset.filter((i) => i.status === "diagnosing").length,
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50/70 dark:bg-background text-slate-900 dark:text-foreground">
      {/* Top Header Section */}
      <div className="px-6 pt-7 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-foreground">
              Incident Audit History
            </h1>
            <p className="text-sm text-slate-500 dark:text-muted-foreground mt-1">
              Chronological audit trail of autonomous remediations, LangGraph diagnoses, and engineering sign-offs.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadIncidents()}
              disabled={loading}
              className="gap-1.5 text-xs h-9 px-3 rounded-xl border-slate-200 dark:border-border bg-white dark:bg-card shadow-xs hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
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
      </div>

      {/* Main Content Area */}
      <div className="px-6 pb-8 space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center justify-between text-xs text-destructive">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-destructive" />
              <span>{error}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => loadIncidents()}
              className="h-7 text-xs border-destructive/30 hover:bg-destructive/10"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Card 1: Remediation Velocity Timeline */}
        <div className="rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs p-6">
          <IncidentTimeline
            onDataLoad={(data) => {
              setAllIncidents(data);
              setIncidents(data);
              setLoading(false);
            }}
          />
        </div>

        {/* Card 2: Incident Audit Log Table */}
        <div className="rounded-2xl bg-white dark:bg-card border border-slate-200/80 dark:border-border shadow-xs overflow-hidden">
          {/* Filter Toolbar with Tabs & Search */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Status filter using shadcn Tabs */}
            <Tabs
              value={statusFilter || "all"}
              onValueChange={handleStatusFilter}
              className="w-full sm:w-auto"
            >
              <TabsList className="bg-slate-100 dark:bg-secondary/70 h-9 p-1 rounded-xl">
                <TabsTrigger
                  value="all"
                  className="text-xs px-3 h-7 gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-background data-[state=active]:text-slate-900 dark:data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                >
                  <span>All Incidents</span>
                  <span className="text-[10px] bg-slate-200/60 dark:bg-secondary px-1.5 py-0.2 rounded-full font-mono text-slate-600 dark:text-muted-foreground">
                    {counts.all}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="healed"
                  className="text-xs px-3 h-7 gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-background data-[state=active]:text-slate-900 dark:data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                >
                  <span>Healed</span>
                  <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.2 rounded-full font-mono font-bold">
                    {counts.healed}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="failed"
                  className="text-xs px-3 h-7 gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-background data-[state=active]:text-slate-900 dark:data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                >
                  <span>Failed</span>
                  <span className="text-[10px] bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 px-1.5 py-0.2 rounded-full font-mono font-bold">
                    {counts.failed}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="pending_approval"
                  className="text-xs px-3 h-7 gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-background data-[state=active]:text-slate-900 dark:data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                >
                  <span>Pending Approval</span>
                  {counts.pending_approval > 0 && (
                    <span className="text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 px-1.5 py-0.2 rounded-full font-mono font-bold">
                      {counts.pending_approval}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="diagnosing"
                  className="text-xs px-3 h-7 gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-background data-[state=active]:text-slate-900 dark:data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                >
                  <span>Diagnosing</span>
                  {counts.diagnosing > 0 && (
                    <span className="text-[10px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 px-1.5 py-0.2 rounded-full font-mono font-bold">
                      {counts.diagnosing}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Search box */}
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-muted-foreground" />
              <Input
                value={search}
                onChange={handleSearch}
                placeholder="Search by container name..."
                className="pl-8 h-9 text-xs rounded-xl border-slate-200 dark:border-border bg-slate-50/50 dark:bg-secondary/40 focus-visible:bg-white dark:focus-visible:bg-background"
              />
              {search && (
                <button
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Incidents Table using shadcn Table */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center h-48">
                <Spinner size={6} />
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={History}
                  title="No incident records found"
                  description={
                    search
                      ? "Try adjusting your search criteria or clear active status filters."
                      : "Recorded crashes and autonomous healing history will be tracked here."
                  }
                />
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-slate-50/70 dark:bg-secondary/30">
                  <TableRow className="border-b border-slate-200/80 dark:border-border">
                    <TableHead className="w-[240px] text-xs font-semibold text-slate-700 dark:text-foreground/80 pl-6">Container</TableHead>
                    <TableHead className="w-[100px] text-xs font-semibold text-slate-700 dark:text-foreground/80">Exit Code</TableHead>
                    <TableHead className="w-[150px] text-xs font-semibold text-slate-700 dark:text-foreground/80">Remediation Status</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-700 dark:text-foreground/80">Outcome & Fix</TableHead>
                    <TableHead className="w-[120px] text-xs font-semibold text-slate-700 dark:text-foreground/80">Duration</TableHead>
                    <TableHead className="w-[160px] text-xs font-semibold text-slate-700 dark:text-foreground/80">Timestamp</TableHead>
                    <TableHead className="w-[90px] text-right text-xs font-semibold text-slate-700 dark:text-foreground/80 pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incidents.map((inc) => {
                    const badge = statusToBadge(inc.status);
                    const secs = inc.durationMs
                      ? (inc.durationMs / 1000).toFixed(1) + "s"
                      : "—";
                    const date = new Date(inc.crashedAt).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    return (
                      <TableRow
                        key={inc._id}
                        onClick={() => setSelectedId(inc._id)}
                        className="cursor-pointer group select-none hover:bg-slate-50/80 dark:hover:bg-accent/40 transition-colors border-b border-slate-100 dark:border-border/50"
                      >
                        {/* Container identity */}
                        <TableCell className="pl-6">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30 flex items-center justify-center flex-shrink-0 group-hover:border-blue-300 dark:group-hover:border-primary/40 transition-colors">
                              <Terminal className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-foreground font-mono text-xs truncate group-hover:text-blue-600 transition-colors">
                                {inc.containerName}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-muted-foreground truncate max-w-[200px] mt-0.5">
                                {inc.scenarioLabel || "Process exit exception"}
                              </div>
                            </div>
                          </div>
                        </TableCell>

                        {/* Exit code */}
                        <TableCell>
                          <code
                            className={`text-xs font-mono px-2 py-0.5 rounded-md border ${
                              inc.exitCode === 0 || inc.exitCode === null
                                ? "bg-slate-100 dark:bg-secondary text-slate-600 dark:text-muted-foreground border-slate-200/60 dark:border-border/60"
                                : inc.exitCode === 137
                                ? "bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20"
                                : "bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                            }`}
                          >
                            {inc.exitCode ?? "—"}
                          </code>
                        </TableCell>

                        {/* Status */}
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <StatusDot status={inc.status} />
                            <Badge variant={badge.variant} className="text-[11px] py-0.5 px-2 font-medium rounded-full">
                              {badge.label}
                            </Badge>
                          </div>
                        </TableCell>

                        {/* Outcome & Fix */}
                        <TableCell>
                          <div className="flex flex-col gap-0.5 max-w-[280px]">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-slate-900 dark:text-foreground capitalize">
                                {inc.outcome || "In Progress"}
                              </span>
                              {inc.humanAction === "approved" && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-medium">
                                Human-Approved
                              </span>
                              )}
                            </div>
                            {inc.proposedFix && (
                              <code className="text-[10px] font-mono text-slate-500 dark:text-muted-foreground truncate">
                                {inc.proposedFix}
                              </code>
                            )}
                          </div>
                        </TableCell>

                        {/* Duration */}
                        <TableCell className="font-mono text-xs text-slate-500 dark:text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>{secs}</span>
                          </div>
                        </TableCell>

                        {/* Timestamp */}
                        <TableCell className="text-xs text-slate-500 dark:text-muted-foreground font-mono">
                          {date}
                        </TableCell>

                        {/* Action */}
                        <TableCell className="text-right pr-6">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(inc._id);
                            }}
                            className="h-7 px-2.5 text-xs text-slate-500 dark:text-muted-foreground hover:text-primary gap-1 rounded-lg"
                          >
                            <span>Inspect</span>
                            <ExternalLink className="w-3 h-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Pagination controls inside card footer */}
          {pages > 1 && (
            <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-100 dark:border-border/60 bg-slate-50/40 dark:bg-secondary/10">
              <span className="text-xs text-slate-500 dark:text-muted-foreground font-mono">
                Page {page} of {pages} · {total} incidents recorded
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="h-8 text-xs rounded-xl border-slate-200 dark:border-border bg-white dark:bg-card shadow-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  disabled={page === pages}
                  className="h-8 text-xs rounded-xl border-slate-200 dark:border-border bg-white dark:bg-card shadow-xs"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Incident detail sheet (smooth animated open & close) */}
      <IncidentDrawer
        incidentId={selectedId}
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}

