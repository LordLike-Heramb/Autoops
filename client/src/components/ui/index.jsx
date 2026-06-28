import { useEffect, useState } from "react";
import { CheckCircle, XCircle, AlertTriangle, Info, X } from "lucide-react";

// ─── StatusDot ────────────────────────────────────────────────────────────────
export function StatusDot({ status }) {
  const map = {
    running:          "bg-green-400",
    healed:           "bg-green-400",
    crashed:          "bg-red-400 animate-pulse",
    detecting:        "bg-red-400 animate-pulse",
    diagnosing:       "bg-yellow-400 animate-pulse",
    pending_approval: "bg-orange-400 animate-pulse",
    executing:        "bg-blue-400 animate-pulse",
    verifying:        "bg-blue-400 animate-pulse",
    failed:           "bg-red-600",
    rejected:         "bg-white/30",
    stopped:          "bg-white/20",
    exited:           "bg-white/20",
  };
  const cls = map[status] || "bg-white/20";
  return <span className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${cls}`} />;
}

// ─── Badge ────────────────────────────────────────────────────────────────────
const badgeStyles = {
  green:  "bg-green-500/15 text-green-400 border-green-500/20",
  red:    "bg-red-500/15 text-red-400 border-red-500/20",
  yellow: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20",
  orange: "bg-orange-500/15 text-orange-400 border-orange-500/20",
  blue:   "bg-blue-500/15 text-blue-400 border-blue-500/20",
  gray:   "bg-white/[0.06] text-white/40 border-white/10",
};

export function Badge({ children, color = "gray" }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${badgeStyles[color]}`}>
      {children}
    </span>
  );
}

export function statusToBadge(status) {
  const map = {
    running:          { color: "green",  label: "Running" },
    healed:           { color: "green",  label: "Healed" },
    crashed:          { color: "red",    label: "Crashed" },
    detecting:        { color: "red",    label: "Detecting" },
    diagnosing:       { color: "yellow", label: "Diagnosing" },
    pending_approval: { color: "orange", label: "Needs Approval" },
    executing:        { color: "blue",   label: "Executing Fix" },
    verifying:        { color: "blue",   label: "Verifying" },
    failed:           { color: "red",    label: "Failed" },
    rejected:         { color: "gray",   label: "Rejected" },
    stopped:          { color: "gray",   label: "Stopped" },
    exited:           { color: "gray",   label: "Exited" },
  };
  return map[status] || { color: "gray", label: status };
}

// ─── Spinner ──────────────────────────────────────────────────────────────────
export function Spinner({ size = 4, className = "" }) {
  return (
    <div
      className={`w-${size} h-${size} rounded-full border-2 border-white/20 border-t-brand-400 animate-spin ${className}`}
    />
  );
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────
export function ProgressBar({ value, max = 100, color = "blue", className = "" }) {
  const pct  = Math.min(100, Math.max(0, (value / max) * 100));
  const cols = {
    blue:   "bg-blue-500",
    green:  "bg-green-500",
    yellow: "bg-yellow-500",
    red:    "bg-red-500",
  };
  const warningColor =
    pct > 90 ? cols.red : pct > 70 ? cols.yellow : cols[color] || cols.blue;
  return (
    <div className={`h-1 rounded-full bg-white/10 overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-500 ${warningColor}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// ─── Toast Notification System ────────────────────────────────────────────────
let _addToast = null;
export function setToastHandler(fn) { _addToast = fn; }
export function toast(message, type = "info", duration = 5000) {
  if (_addToast) _addToast({ message, type, duration, id: Date.now() });
}

export function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    setToastHandler((t) => {
      setToasts((prev) => [...prev, t]);
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), t.duration);
    });
  }, []);

  const icons = {
    success: <CheckCircle className="w-4 h-4 text-green-400" />,
    error:   <XCircle    className="w-4 h-4 text-red-400" />,
    warning: <AlertTriangle className="w-4 h-4 text-yellow-400" />,
    info:    <Info       className="w-4 h-4 text-blue-400" />,
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="animate-slide-in pointer-events-auto flex items-start gap-3 px-4 py-3 bg-surface-50 border border-white/10 rounded-xl shadow-2xl max-w-sm"
        >
          <span className="mt-0.5 flex-shrink-0">{icons[t.type] || icons.info}</span>
          <span className="text-sm text-white/80 leading-snug">{t.message}</span>
          <button
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className="ml-auto flex-shrink-0 text-white/30 hover:text-white/60"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
      <div className="w-12 h-12 rounded-xl bg-white/[0.04] flex items-center justify-center">
        <Icon className="w-6 h-6 text-white/20" />
      </div>
      <div>
        <div className="text-sm font-medium text-white/50">{title}</div>
        {description && <div className="text-xs text-white/30 mt-1">{description}</div>}
      </div>
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.06]">
      <div>
        <h1 className="text-base font-semibold text-white">{title}</h1>
        {subtitle && <p className="text-xs text-white/40 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
