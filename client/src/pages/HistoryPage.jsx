import { useState, useEffect, useCallback } from "react";
import { History, Search, ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { api } from "../lib/api";
import { useSocket } from "../hooks/useSocket";
import { IncidentTimeline } from "../components/incidents/IncidentTimeline";
import { PageHeader, EmptyState, Spinner, Badge, statusToBadge, toast } from "../components/ui";
import { IncidentDrawer } from "../components/incidents/IncidentDrawer";

const STATUS_FILTERS = [
  { value: "",                label: "All" },
  { value: "healed",         label: "Healed" },
  { value: "failed",         label: "Failed" },
  { value: "pending_approval", label: "Pending" },
  { value: "diagnosing",     label: "Diagnosing" },
];

export default function HistoryPage() {
  const [incidents,     setIncidents]     = useState([]);
  const [total,         setTotal]         = useState(0);
  const [page,          setPage]          = useState(1);
  const [pages,         setPages]         = useState(1);
  const [search,        setSearch]        = useState("");
  const [statusFilter,  setStatusFilter]  = useState("");
  const [loading,       setLoading]       = useState(true);
  const [selectedId,    setSelectedId]    = useState(null);

  const LIMIT = 15;

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, limit: LIMIT });
      if (search)       params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      const r = await api.get(`/api/incidents?${params}`);
      setIncidents(r.data.incidents);
      setTotal(r.data.total);
      setPages(r.data.pages || 1);
    } catch (e) {
      toast("Failed to load incidents", "error");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => { loadIncidents(); }, [loadIncidents]);

  // Refresh list when a new incident arrives
  useSocket({
    "incident:new":    useCallback(() => { if (page === 1) loadIncidents(); }, [page, loadIncidents]),
    "incident:healed": useCallback(() => loadIncidents(), [loadIncidents]),
    "incident:failed": useCallback(() => loadIncidents(), [loadIncidents]),
  });

  function handleSearch(e) {
    setSearch(e.target.value);
    setPage(1);
  }

  function handleStatusFilter(val) {
    setStatusFilter(val);
    setPage(1);
  }

  return (
    <div className="flex h-full">
      {/* Main panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <PageHeader
          title="Incident History"
          subtitle={`${total} total incidents`}
        />

        {/* Timeline chart */}
        <IncidentTimeline onDataLoad={(data) => { setIncidents(data); setLoading(false); }} />
        <div className="border-t border-white/[0.06]" />
        {/* Filters bar */}
        <div className="px-6 py-3 border-b border-white/[0.06] flex items-center gap-3 flex-shrink-0">
          {/* Search */}
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
            <input
              value={search}
              onChange={handleSearch}
              placeholder="Search by container name..."
              className="w-full pl-8 pr-3 py-2 bg-white/[0.05] border border-white/[0.08] rounded-lg text-sm text-white placeholder-white/25 focus:outline-none focus:border-brand-500 transition-colors"
            />
            {search && (
              <button
                onClick={() => { setSearch(""); setPage(1); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status filter pills */}
          <div className="flex items-center gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => handleStatusFilter(f.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === f.value
                    ? "bg-brand-600 text-white"
                    : "text-white/40 hover:text-white/70 hover:bg-white/[0.05]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center h-40"><Spinner size={6} /></div>
          ) : incidents.length === 0 ? (
            <EmptyState
              icon={History}
              title="No incidents found"
              description={search ? "Try a different search term" : "Incidents will appear here after a container crashes"}
            />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  {["Container", "Exit Code", "Status", "Outcome", "Duration", "Crashed At", ""].map((h) => (
                    <th
                      key={h}
                      className="text-left text-[11px] font-medium text-white/30 uppercase tracking-wider px-6 py-3"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc, i) => {
                  const badge = statusToBadge(inc.status);
                  const secs  = inc.durationMs ? (inc.durationMs / 1000).toFixed(1) + "s" : "—";
                  const date  = new Date(inc.crashedAt).toLocaleString("en-IN", {
                    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
                  });
                  return (
                    <tr
                      key={inc._id}
                      className={`border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors ${
                        i % 2 === 0 ? "" : "bg-white/[0.01]"
                      }`}
                      onClick={() => setSelectedId(inc._id)}
                    >
                      <td className="px-6 py-3.5 font-medium text-white">{inc.containerName}</td>
                      <td className="px-6 py-3.5">
                        <code className="text-xs text-white/50 bg-white/[0.05] px-1.5 py-0.5 rounded">
                          {inc.exitCode ?? "—"}
                        </code>
                      </td>
                      <td className="px-6 py-3.5">
                        <Badge color={badge.color}>{badge.label}</Badge>
                      </td>
                      <td className="px-6 py-3.5 text-white/40 capitalize">
                        {inc.outcome || "—"}
                      </td>
                      <td className="px-6 py-3.5 text-white/40 font-mono text-xs">{secs}</td>
                      <td className="px-6 py-3.5 text-white/40 text-xs">{date}</td>
                      <td className="px-6 py-3.5">
                        <ExternalLink className="w-3.5 h-3.5 text-white/20 hover:text-white/50" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between px-6 py-3 border-t border-white/[0.06] flex-shrink-0">
            <span className="text-xs text-white/30">
              Page {page} of {pages} · {total} incidents
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg text-white/40 hover:text-white/70 hover:bg-white/[0.05] disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page === pages}
                className="p-1.5 rounded-lg text-white/40 hover:text-white/70 hover:bg-white/[0.05] disabled:opacity-30 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Incident detail drawer */}
      {selectedId && (
        <IncidentDrawer
          incidentId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
