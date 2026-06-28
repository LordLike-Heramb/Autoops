import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { setSoundEnabled, isSoundEnabled } from "../../lib/sounds";

export function SoundToggle() {
  const [on, setOn] = useState(isSoundEnabled());

  function toggle() {
    const next = !on;
    setOn(next);
    setSoundEnabled(next);
  }

  return (
    <button
      onClick={toggle}
      title={on ? "Mute sound alerts" : "Enable sound alerts"}
      className={`p-1.5 rounded-lg transition-colors ${
        on
          ? "text-brand-400 hover:bg-brand-600/10"
          : "text-white/20 hover:text-white/40 hover:bg-white/[0.06]"
      }`}
    >
      {on ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
    </button>
  );
}
