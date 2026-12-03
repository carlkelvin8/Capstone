"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { questSfx } from "./sound-effects";

interface SfxToggleButtonProps {
  className?: string;
}

export function SfxToggleButton({ className }: SfxToggleButtonProps) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(questSfx.isMuted());
    return questSfx.subscribe((next) => setMuted(next));
  }, []);

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => questSfx.toggleMuted()}
      aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
      aria-pressed={!muted}
      className={className}
    >
      {muted ? (
        <VolumeX className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      ) : (
        <Volume2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
      )}
      <span>{muted ? "SFX Off" : "SFX On"}</span>
    </Button>
  );
}
