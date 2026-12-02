"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { Button } from "@/shared/ui/button";
import type { TouchInputState } from "../types";

interface TouchControlsProps {
  visible: boolean;
  canInteract: boolean;
  onChange: (next: TouchInputState) => void;
  onInteract: () => void;
}

export function TouchControls({
  visible,
  canInteract,
  onChange,
  onInteract,
}: TouchControlsProps) {
  const [state, setState] = useState<TouchInputState>({
    left: false,
    right: false,
    jump: false,
  });

  if (!visible) return null;

  function updateKey(key: keyof TouchInputState, value: boolean) {
    const next = { ...state, [key]: value };
    setState(next);
    onChange(next);
  }

  return (
    <div
      aria-label="Touch controls"
      className="flex items-center justify-between rounded-lg border bg-card px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move left"
          onPointerDown={() => updateKey("left", true)}
          onPointerUp={() => updateKey("left", false)}
          onPointerLeave={() => updateKey("left", false)}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move right"
          onPointerDown={() => updateKey("right", true)}
          onPointerUp={() => updateKey("right", false)}
          onPointerLeave={() => updateKey("right", false)}
        >
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex items-center gap-2">
        {canInteract ? (
          <Button type="button" size="sm" onClick={onInteract}>
            Interact
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Jump"
          onPointerDown={() => updateKey("jump", true)}
          onPointerUp={() => updateKey("jump", false)}
          onPointerLeave={() => updateKey("jump", false)}
        >
          <ArrowUp className="h-4 w-4" />
          <span>Jump</span>
        </Button>
      </div>
    </div>
  );
}
