"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ErrorState } from "@/shared/ui/error-state";
import { LoadingState } from "@/shared/ui/loading-state";
import { QuestMentorModal } from "@/modules/quest-engine/components/QuestMentorModal";
import {
  QuestTrackerCompact,
  selectActiveTrackedQuest,
} from "@/modules/quest-engine/components/QuestTrackerCompact";
import type { QuestCompletionOutcome } from "@/modules/quest-engine/types";
import { GameEventBus, type InteractionTarget } from "../managers/GameEventBus";
import type { AuthorizedGameWorldPayload } from "../types";
import { GameHud } from "./GameHud";
import { PauseMenuModal } from "./PauseMenuModal";
import { PhaserGameContainer } from "./PhaserGameContainer";
import { TouchControls } from "./TouchControls";

interface SideScrollingWorldPlayerProps {
  payload: AuthorizedGameWorldPayload;
  exitHref: string;
}

export function SideScrollingWorldPlayer({
  payload,
  exitHref,
}: SideScrollingWorldPlayerProps) {
  const router = useRouter();
  const bus = useMemo(() => new GameEventBus(), []);
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [promptTarget, setPromptTarget] = useState<InteractionTarget | null>(
    null
  );
  const [activeDialogue, setActiveDialogue] =
    useState<InteractionTarget | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(false);
  const [liveXp, setLiveXp] = useState(payload.studentXp);
  const [liveLevel, setLiveLevel] = useState(payload.studentLevel);
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  useEffect(() => {
    setLiveXp(payload.studentXp);
    setLiveLevel(payload.studentLevel);
  }, [payload.studentXp, payload.studentLevel]);

  useEffect(() => {
    if (!rewardToast) return;
    const timer = setTimeout(() => setRewardToast(null), 4500);
    return () => clearTimeout(timer);
  }, [rewardToast]);

  useEffect(() => {
    const isTouchDevice =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    setShowTouchControls(isTouchDevice);

    const unsubs = [
      bus.on("world:ready", () => setReady(true)),
      bus.on("world:error", ({ message }) => setErrorMessage(message)),
      bus.on("prompt:change", (target) => setPromptTarget(target)),
      bus.on("dialogue:open", (target) => setActiveDialogue(target)),
      bus.on("pause:toggle", (paused) => setIsPaused(paused)),
      bus.on("scene:exit", () => router.push(exitHref)),
    ];

    return () => {
      for (const unsub of unsubs) unsub();
      bus.clear();
    };
  }, [bus, exitHref, router]);

  if (errorMessage) {
    return (
      <ErrorState title="Unable to launch 2D world" message={errorMessage} />
    );
  }

  const trackedQuest = selectActiveTrackedQuest(payload.quests);
  const activeModalQuest =
    activeDialogue?.kind === "npc" && activeDialogue.quest
      ? payload.quests.find((q) => q.id === activeDialogue.quest?.id) ??
        activeDialogue.quest
      : null;

  function handleQuestUpdated(outcome?: QuestCompletionOutcome | null) {
    if (outcome?.completed) {
      setLiveXp(outcome.totalXp);
      setLiveLevel(outcome.level);
      if (outcome.xpAwarded > 0 || outcome.awardedBadgeIds.length > 0) {
        const parts: string[] = [];
        if (outcome.xpAwarded > 0) parts.push(`+${outcome.xpAwarded} XP`);
        if (outcome.awardedBadgeIds.length > 0) {
          parts.push(
            `${outcome.awardedBadgeIds.length} achievement${
              outcome.awardedBadgeIds.length > 1 ? "s" : ""
            } unlocked`
          );
        }
        setRewardToast(`Reward granted: ${parts.join(" · ")} (Level ${outcome.level})`);
      }
    }
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <GameHud
        level={liveLevel}
        xp={liveXp}
        activeQuestTitle={trackedQuest?.title ?? null}
        promptTarget={promptTarget}
        onPause={() => bus.emit("pause:toggle", true)}
        onInteract={() => bus.emit("interact:trigger")}
      />

      {rewardToast ? (
        <p
          role="status"
          className="rounded-md border bg-secondary/70 px-3 py-1.5 text-xs font-medium text-foreground"
        >
          {rewardToast}
        </p>
      ) : null}

      <QuestTrackerCompact quests={payload.quests} />

      {!ready ? <LoadingState label="Loading 2D world and assets..." /> : null}

      <PhaserGameContainer payload={payload} bus={bus} />

      <TouchControls
        visible={showTouchControls}
        canInteract={Boolean(promptTarget)}
        onChange={(next) => bus.emit("touch:input", next)}
        onInteract={() => bus.emit("interact:trigger")}
      />

      <p className="text-xs text-muted-foreground">
        Desktop controls: Arrow keys or A/D to move, Space/W/Up to jump, E to
        interact, Esc to pause.
      </p>

      <PauseMenuModal
        open={isPaused}
        showTouchControls={showTouchControls}
        onToggleTouchControls={setShowTouchControls}
        onResume={() => bus.emit("pause:toggle", false)}
        onExitWorld={() => router.push(exitHref)}
      />

      <QuestMentorModal
        open={Boolean(activeDialogue && activeDialogue.kind === "npc")}
        worldId={payload.worldId}
        npcName={
          activeDialogue?.kind === "npc" ? activeDialogue.npcName : "Mentor"
        }
        quest={activeModalQuest}
        onQuestUpdated={handleQuestUpdated}
        onClose={() => {
          setActiveDialogue(null);
          bus.emit("pause:toggle", false);
        }}
      />
    </div>
  );
}
