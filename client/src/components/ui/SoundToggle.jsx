import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { setSoundEnabled, isSoundEnabled } from "../../lib/sounds";
import { Button } from "./button";

export function SoundToggle() {
  const [on, setOn] = useState(isSoundEnabled());

  function toggle() {
    const next = !on;
    setOn(next);
    setSoundEnabled(next);
  }

  return (
    <Button
      variant="ghost"
      size="iconSm"
      onClick={toggle}
      title={on ? "Mute sound alerts" : "Enable sound alerts"}
      className={on ? "text-primary hover:text-primary" : "text-muted-foreground hover:text-foreground"}
    >
      {on ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
    </Button>
  );
}
