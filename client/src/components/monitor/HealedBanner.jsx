import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { Button } from "../ui/button";

export function HealedBanner({ containerName, durationMs, onDismiss }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setVisible(false);
      setTimeout(onDismiss, 400);
    }, 5000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  const secs = durationMs ? (durationMs / 1000).toFixed(1) : null;

  return (
    <div
      className={`
        fixed top-0 left-0 right-0 z-40 transition-all duration-400
        ${visible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"}
      `}
    >
      <div className="flex items-center justify-center gap-3 px-6 py-2.5 bg-emerald-500/20 border-b border-emerald-500/30 backdrop-blur-md shadow-lg">
        <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
        <span className="text-sm font-medium text-emerald-200">
          🎉 Remediation Success!{" "}
          <span className="font-bold text-white font-mono">{containerName}</span>
          {" "}is back online
          {secs && <span className="text-emerald-300/80 font-normal font-mono"> · {secs}s total</span>}
        </span>
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => {
            setVisible(false);
            setTimeout(onDismiss, 400);
          }}
          className="ml-4 h-6 w-6 text-emerald-300 hover:text-white hover:bg-emerald-500/20"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}
