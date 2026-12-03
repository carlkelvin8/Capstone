"use client";

import { ArrowLeft, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { questSfx } from "@/game/audio/sound-effects";
import { bossForSubject } from "@/game/quest-run/boss-for-subject";
import {
  EASY_HIT_DAMAGE,
  SPECIAL_HIT_DAMAGE,
  SPECIAL_MOVE_NAMES,
  type RunState,
} from "@/game/quest-run/engine";
import { Button } from "@/shared/ui/button";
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
  const gameplayRef = useRef<HTMLDivElement | null>(null);
  const bus = useMemo(() => new GameEventBus(), []);
  const worldBoss = useMemo(
    () => bossForSubject(payload.subjectName),
    [payload.subjectName]
  );
  const specialMoveName =
    SPECIAL_MOVE_NAMES[payload.selectedCharacter.slug] ?? "Special Strike";

  const [ready, setReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
  const [rewardLevel, setRewardLevel] = useState<number | null>(null);
  const [bossState, setBossState] = useState<RunState | null>(null);

  useEffect(() => {
    setLiveXp(payload.studentXp);
    setLiveLevel(payload.studentLevel);
  }, [payload.studentXp, payload.studentLevel]);

  useEffect(() => {
    function syncFullscreenState() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }

    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setRewardToast("Browser fullscreen is unavailable. You can keep playing in the full game view.");
    }
  }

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
      bus.on("world:boss-state", (next) => setBossState(next)),
    ];

    return () => {
      for (const unsub of unsubs) unsub();
      bus.clear();
    };
  }, [bus, exitHref, router]);

  // Support 1-4 number keys for instant pop-up answering in WorldScene!
  useEffect(() => {
    if (bossState?.status !== "question") return;
    const pending = bossState.pendingQuestion;
    if (!pending) return;

    function onKeyDown(e: KeyboardEvent) {
      const idx = Number.parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < pending!.options.length) {
        e.preventDefault();
        bus.emit("world:answer-question", idx);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bus, bossState]);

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
      questSfx.heal();
      setRewardLevel(outcome.level > liveLevel ? outcome.level : null);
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
        setRewardToast(
          `Reward granted: ${parts.join(" · ")} (Level ${outcome.level})`
        );
      }
    }
    router.refresh();
  }

  const pendingQuestion = bossState?.pendingQuestion ?? null;
  const specialReady =
    bossState !== null && bossState.specialCharge >= bossState.specialChargeMax;
  const bossPct = bossState
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round((bossState.bossHp / Math.max(1, bossState.bossMaxHp)) * 100)
        )
      )
    : 100;

  return (
    <div ref={gameplayRef} className="rpg-gameplay space-y-3">
      <div className="rpg-gameplay-heading flex items-center gap-3 text-xs">
        <Link href={exitHref} className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </Link>
        <span className="font-semibold">{payload.worldTitle}</span>
      </div>
      <GameHud
        level={liveLevel}
        xp={liveXp}
        activeQuestTitle={trackedQuest?.title ?? null}
        promptTarget={promptTarget}
        onPause={() => bus.emit("pause:toggle", true)}
        onInteract={() => bus.emit("interact:trigger")}
        onResetScene={() => bus.emit("scene:reset")}
        onToggleFullscreen={toggleFullscreen}
        isFullscreen={isFullscreen}
      />

          {/* Live In-World Kalaban XP & Special Charge Status Bar */}
          {bossState ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/95 px-4 py-2.5 text-xs text-slate-100">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-white">
                  {payload.selectedCharacter.name}:{" "}
                  <span className="text-rose-400">
                    {"♥".repeat(bossState.hearts)}
                    <span className="text-slate-600">
                      {"♥".repeat(
                        Math.max(0, bossState.maxHearts - bossState.hearts)
                      )}
                    </span>
                  </span>
                </span>

                <button
                  type="button"
                  disabled={!specialReady || bossState.status !== "running"}
                  onClick={() => bus.emit("world:trigger-special")}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-bold transition-all ${
                    specialReady && bossState.status === "running"
                      ? "animate-pulse border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] hover:bg-amber-300"
                      : "border-slate-700 bg-slate-800 text-slate-300"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {specialReady
                      ? `★ ${specialMoveName} Ready! [Q]`
                      : `Special Charge ${bossState.specialCharge}/${bossState.specialChargeMax}`}
                  </span>
                </button>

                {bossState.lastEvent?.healed ? (
                  <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 font-bold text-emerald-300">
                    +{bossState.lastEvent.healed} ♥ Healed!
                  </span>
                ) : null}

                {bossState.lastEvent ? (
                  <span
                    className={
                      bossState.lastEvent.type === "miss" ||
                      bossState.lastEvent.type === "obstacle"
                        ? "font-semibold text-rose-300"
                        : "text-emerald-300"
                    }
                  >
                    {bossState.lastEvent.message}
                    {bossState.lastEvent.explanation
                      ? ` (${bossState.lastEvent.explanation})`
                      : ""}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-3">
                <div className="min-w-[185px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-rose-300">
                      Kalaban: {worldBoss.name}
                    </span>
                    <span className="font-mono font-bold text-white">
                      {bossState.bossHp}/{bossState.bossMaxHp} XP
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-300"
                      style={{ width: `${bossPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {rewardToast ? (
            <p role="status" className="rpg-quest-reward">
              {rewardLevel !== null ? (
                <strong className="rpg-level-up">
                  Level {rewardLevel} unlocked
                </strong>
              ) : null}
              {rewardToast}
            </p>
          ) : null}

          <QuestTrackerCompact quests={payload.quests} />

          {!ready ? (
            <LoadingState label="Loading 2D world and assets..." />
          ) : null}

          {/* World Canvas + Live Pop-Up Question & Victory Overlays */}
          <div className="rpg-gameplay-stage relative">
            <PhaserGameContainer payload={payload} bus={bus} />

            {bossState?.status === "question" && pendingQuestion ? (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={
                  pendingQuestion.difficulty === "hard"
                    ? "Special move hard question"
                    : "Pop-up strike question"
                }
                className="absolute inset-0 z-30 flex items-center justify-center rounded-lg bg-slate-950/75 p-4 backdrop-blur-sm"
              >
                <div
                  className={`w-full max-w-md rounded-2xl border-2 p-5 shadow-2xl sm:p-6 ${
                    pendingQuestion.difficulty === "hard"
                      ? "border-amber-400 bg-gradient-to-b from-amber-950/95 via-slate-900/98 to-slate-950 shadow-[0_0_50px_rgba(251,191,36,0.35)]"
                      : "border-sky-400 bg-gradient-to-b from-slate-900/98 to-slate-950 shadow-[0_0_40px_rgba(56,189,248,0.25)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                        pendingQuestion.difficulty === "hard"
                          ? "bg-amber-400 text-slate-950"
                          : "bg-sky-400 text-slate-950"
                      }`}
                    >
                      {pendingQuestion.difficulty === "hard"
                        ? `★ SPECIAL MOVE · -${SPECIAL_HIT_DAMAGE} XP`
                        : `? ONE-HIT STRIKE · -${EASY_HIT_DAMAGE} XP`}
                    </span>
                    <span className="font-mono text-xs text-slate-300">
                      {pendingQuestion.topic}
                    </span>
                  </div>

                  <p
                    className={`mt-2.5 text-xs font-semibold ${
                      pendingQuestion.difficulty === "hard"
                        ? "text-amber-300"
                        : "text-slate-300"
                    }`}
                  >
                    {pendingQuestion.difficulty === "hard"
                      ? `Answer in 1 hit to unleash ${payload.selectedCharacter.name}'s ${specialMoveName}!`
                      : `Answer in 1 hit to strike ${worldBoss.name}!`}
                  </p>

                  <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    {pendingQuestion.prompt}
                  </h3>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    {pendingQuestion.options.map((opt, idx) => (
                      <button
                        key={`${pendingQuestion.id}-${idx}`}
                        type="button"
                        onClick={() => bus.emit("world:answer-question", idx)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-bold text-white transition-all hover:-translate-y-0.5 ${
                          pendingQuestion.difficulty === "hard"
                            ? "border-amber-400/35 bg-slate-800/90 hover:border-amber-300 hover:bg-amber-500/20"
                            : "border-white/15 bg-slate-800/90 hover:border-sky-300 hover:bg-sky-500/20"
                        }`}
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 font-mono text-xs text-slate-200">
                          {idx + 1}
                        </span>
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>

                  <p className="mt-3 text-center font-mono text-[11px] text-slate-400">
                    Click an answer or press keys [1] – [4]
                  </p>
                </div>
              </div>
            ) : null}

            {bossState?.status === "won" ? (
              <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-4">
                <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/60 bg-slate-900/95 px-5 py-3 text-xs text-white shadow-2xl">
                  <span className="font-bold text-amber-300">
                    ★ {worldBoss.name} Defeated! (0 XP remaining)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => bus.emit("scene:reset")}
                    className="h-7 bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Scene &amp; Rematch [R]</span>
                  </Button>
                </div>
              </div>
            ) : null}

            {bossState?.status === "lost" ? (
              <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center px-4">
                <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-rose-400/70 bg-slate-950/95 px-5 py-3 text-xs text-white shadow-2xl">
                  <span className="font-bold text-rose-300">
                    ✖ {payload.selectedCharacter.name} Knocked Out! (0/3 ♥)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => bus.emit("scene:reset")}
                    className="h-7 bg-rose-500 px-3 text-xs font-bold text-white hover:bg-rose-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Scene &amp; Try Again [R]</span>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          <TouchControls
            visible={showTouchControls}
            canInteract={Boolean(promptTarget)}
            onChange={(next) => bus.emit("touch:input", next)}
            onInteract={() => bus.emit("interact:trigger")}
          />

          <p className="text-xs text-muted-foreground">
            Controls: Arrow keys or A/D to move · Space/W/Up to Mario-jump &amp;
            mid-air Flappy-boost into [?] &amp; [★] blocks · [1–4] answer
            pop-ups · [Q] Special Move · [R] Reset Scene · [E] talk to mentor.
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
