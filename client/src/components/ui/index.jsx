import { useEffect, useState } from "react";
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

// Export all shadcn primitives
export * from "./button";
export * from "./card";
export * from "./badge";
export * from "./input";
export * from "./dialog";
export * from "./sheet";
export * from "./tabs";
export * from "./progress";
export * from "./table";
export * from "./scroll-area";
export * from "./separator";
export * from "./skeleton";
export * from "./tooltip";
export * from "./sidebar";

// ─── StatusDot ────────────────────────────────────────────────────────────────
export function StatusDot({ status, className }) {
  const map = {
    running:          "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]",
    healed:           "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]",
    crashed:          "bg-rose-500 animate-pulse shadow-[0_0_10px_rgba(244,63,94,0.7)]",
    detecting:        "bg-rose-500 animate-pulse shadow-[0_0_10px_rgba(244,63,94,0.7)]",
    diagnosing:       "bg-amber-400 animate-pulse shadow-[0_0_10px_rgba(251,191,36,0.6)]",
    pending_approval: "bg-orange-500 animate-pulse shadow-[0_0_10px_rgba(249,115,22,0.6)]",
    executing:        "bg-sky-400 animate-pulse shadow-[0_0_10px_rgba(56,189,248,0.6)]",
    verifying:        "bg-teal-400 animate-pulse shadow-[0_0_10px_rgba(45,212,191,0.6)]",
    failed:           "bg-rose-600",
    rejected:         "bg-muted-foreground/40",
    stopped:          "bg-muted-foreground/30",
    exited:           "bg-muted-foreground/30",
  };
  const cls = map[status] || "bg-muted-foreground/30";
  return (
    <span
      className={cn("inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 transition-colors", cls, className)}
    />
  );
}

export function statusToBadge(status) {
  const map = {
    running:          { color: "green",  variant: "success",     label: "Running" },
    healed:           { color: "green",  variant: "success",     label: "Healed" },
    crashed:          { color: "red",    variant: "destructive", label: "Crashed" },
    detecting:        { color: "red",    variant: "destructive", label: "Detecting" },
    diagnosing:       { color: "yellow", variant: "warning",     label: "Diagnosing" },
    pending_approval: { color: "orange", variant: "warning",     label: "Needs Approval" },
    executing:        { color: "blue",   variant: "info",        label: "Executing Fix" },
    verifying:        { color: "blue",   variant: "info",        label: "Verifying" },
    failed:           { color: "red",    variant: "destructive", label: "Failed" },
    rejected:         { color: "gray",   variant: "secondary",   label: "Rejected" },
    stopped:          { color: "gray",   variant: "secondary",   label: "Stopped" },
    exited:           { color: "gray",   variant: "secondary",   label: "Exited" },
  };
  return map[status] || { color: "gray", variant: "secondary", label: status };
}

// ─── Spinner ──────────────────────────────────────────────────────────────────
export function Spinner({ size = 4, className = "" }) {
  return (
    <div
      className={cn(
        `w-${size} h-${size} rounded-full border-2 border-primary/20 border-t-primary animate-spin`,
        className
      )}
    />
  );
}

// ─── ProgressBar ─────────────────────────────────────────────────────────────
export function ProgressBar({ value, max = 100, color = "blue", className = "" }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const cols = {
    blue:   "bg-sky-500",
    green:  "bg-emerald-500",
    yellow: "bg-amber-500",
    red:    "bg-rose-500",
  };
  const warningColor =
    pct > 90 ? cols.red : pct > 70 ? cols.yellow : cols[color] || cols.blue;
  return (
    <div className={cn("h-1.5 rounded-full bg-secondary overflow-hidden", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-500", warningColor)}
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
    success: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
    error:   <XCircle className="w-4 h-4 text-rose-400" />,
    warning: <AlertTriangle className="w-4 h-4 text-amber-400" />,
    info:    <Info className="w-4 h-4 text-sky-400" />,
  };

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="animate-slide-in pointer-events-auto flex items-start gap-3 px-4 py-3 bg-card/95 backdrop-blur-md border border-border rounded-xl shadow-xl max-w-sm"
        >
          <span className="mt-0.5 flex-shrink-0">{icons[t.type] || icons.info}</span>
          <span className="text-xs text-foreground/90 leading-snug">{t.message}</span>
          <button
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className="ml-auto flex-shrink-0 text-muted-foreground hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
      <div className="w-12 h-12 rounded-2xl bg-secondary/60 border border-border/80 flex items-center justify-center">
        <Icon className="w-6 h-6 text-muted-foreground" />
      </div>
      <div>
        <div className="text-sm font-semibold text-foreground">{title}</div>
        {description && <div className="text-xs text-muted-foreground mt-1 max-w-sm">{description}</div>}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-card/40 backdrop-blur-xs flex-shrink-0">
      <div>
        <h1 className="text-base font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
