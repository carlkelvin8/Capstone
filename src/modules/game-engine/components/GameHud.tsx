"use client";

import { Maximize2, Minimize2, Pause, RotateCcw } from "lucide-react";
import { SfxToggleButton } from "@/game/audio/SfxToggleButton";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import type { InteractionTarget } from "../managers/GameEventBus";

interface GameHudProps {
  level: number;
  xp: number;
  activeQuestTitle: string | null;
  promptTarget: InteractionTarget | null;
  onPause: () => void;
  onInteract: () => void;
  onResetScene?: () => void;
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
}

export function GameHud({
  level,
  xp,
  activeQuestTitle,
  promptTarget,
  onPause,
  onInteract,
  onResetScene,
  onToggleFullscreen,
  isFullscreen,
}: GameHudProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-2.5 text-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <Badge variant="secondary">Level {level}</Badge>
        <span className="font-medium">{xp} XP</span>
        {activeQuestTitle ? (
          <span className="text-muted-foreground">
            Quest: <strong className="text-foreground">{activeQuestTitle}</strong>
          </span>
        ) : null}
      </div>

      <div
        data-testid="gameplay-action-buttons"
        className="rpg-gameplay-actions flex min-w-0 flex-wrap items-center gap-2 sm:justify-end"
      >
        {promptTarget ? (
          <Button size="sm" onClick={onInteract}>
            {promptTarget.kind === "npc"
              ? `Talk to ${promptTarget.npcName} [E]`
              : `${promptTarget.label} [E]`}
          </Button>
        ) : null}
        {onResetScene ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onResetScene}
            aria-label="Reset scene"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Scene</span>
          </Button>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
        </Button>
        <SfxToggleButton />
        <Button
          variant="outline"
          size="sm"
          onClick={onPause}
          aria-label="Pause game"
        >
          <Pause className="h-4 w-4" aria-hidden="true" />
          <span>Pause</span>
        </Button>
      </div>
    </div>
  );
}
