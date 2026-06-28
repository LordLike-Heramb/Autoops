import { useEffect, useState } from "react";
import { CheckCircle } from "lucide-react";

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
      <div className="flex items-center justify-center gap-3 px-6 py-3 bg-green-500/20 border-b border-green-500/30 backdrop-blur-sm">
        <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0" />
        <span className="text-sm font-medium text-green-300">
          🎉 Healed!{" "}
          <span className="font-bold text-green-200">{containerName}</span>
          {" "}is back online
          {secs && <span className="text-green-400/70 font-normal"> · fixed in {secs}s</span>}
        </span>
        <button
          onClick={() => { setVisible(false); setTimeout(onDismiss, 400); }}
          className="ml-4 text-green-400/60 hover:text-green-300 text-xs"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
