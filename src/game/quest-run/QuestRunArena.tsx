"use client";

import Image from "next/image";
import { Maximize2, Minimize2, RotateCcw, Sparkles, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import { SfxToggleButton } from "@/game/audio/SfxToggleButton";
import { Button } from "@/shared/ui/button";
import { bossForSubject } from "./boss-for-subject";
import {
  EASY_HIT_DAMAGE,
  QuestRunEngine,
  SPECIAL_HIT_DAMAGE,
} from "./engine";
import type { QuestRunScene } from "./QuestRunScene";

interface QuestRunArenaProps {
  subjectName: string;
  worldTitle: string;
  character: PlayableCharacterDefinition;
  onBackToExplore?: () => void;
}

export function QuestRunArena({
  subjectName,
  worldTitle,
  character,
  onBackToExplore,
}: QuestRunArenaProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<QuestRunScene | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (arenaRef.current?.requestFullscreen) {
        await arenaRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen errors if blocked by browser policy
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function"
    ) {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const [canvasReady, setCanvasReady] = useState(false);

  const boss = useMemo(() => bossForSubject(subjectName), [subjectName]);
  const engine = useMemo(
    () =>
      new QuestRunEngine({
        subjectName,
        characterSlug: character.slug,
      }),
    [subjectName, character.slug]
  );

  const state = useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    engine.getState
  );

  // Mount Phaser QuestRunScene dynamically in browser
  useEffect(() => {
    let cancelled = false;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;

    async function mount() {
      const parent = containerRef.current;
      if (
        !parent ||
        typeof document === "undefined" ||
        (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))
      ) {
        return;
      }

      setCanvasReady(false);
      const [
        { default: Phaser },
        { QuestRunScene: SceneClass, RUN_HEIGHT, RUN_WIDTH },
      ] = await Promise.all([import("phaser"), import("./QuestRunScene")]);

      if (cancelled || !containerRef.current) return;

      const scene = new SceneClass({
        engine,
        character,
        boss,
        reducedMotion,
        onReady: () => {
          if (!cancelled) setCanvasReady(true);
        },
      });
      sceneRef.current = scene;

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: containerRef.current,
        width: RUN_WIDTH,
        height: RUN_HEIGHT,
        backgroundColor: "#162b4d",
        pixelArt: true,
        roundPixels: true,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
        },
        physics: {
          default: "arcade",
          arcade: {
            gravity: { x: 0, y: 0 },
            debug: false,
          },
        },
        scene: [scene],
      });
    }

    void mount();

    return () => {
      cancelled = true;
      sceneRef.current = null;
      if (game) {
        game.destroy(true);
        game = null;
      }
    };
  }, [engine, character, boss, reducedMotion]);

  const [answerReview, setAnswerReview] = useState<ReturnType<typeof engine.answer>>(null);
  const reviewRef = useRef<HTMLDialogElement | null>(null);
  const reviewScene = useRef<QuestRunScene | null>(null);

  const submitRunAnswer = useCallback((index: number) => {
    const event = engine.answer(index);
    if (!event) return;
    const scene = sceneRef.current;
    if (scene && engine.getState().status === "running") {
      scene.scene.pause();
      reviewScene.current = scene;
    }
    setAnswerReview(event);
  }, [engine]);

  useEffect(() => {
    if (answerReview && !reviewRef.current?.open) reviewRef.current?.showModal();
  }, [answerReview]);

  const finishReview = () => {
    reviewRef.current?.close();
    if (reviewScene.current === sceneRef.current) reviewScene.current?.scene.resume();
    reviewScene.current = null;
    setAnswerReview(null);
  };

  // Support 1-4 number keys for instant pop-up answering + Enter/R on end screen
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (answerReview || e.repeat || e.defaultPrevented) return;
      if (state.status === "question" && state.pendingQuestion) {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < state.pendingQuestion.options.length) {
          e.preventDefault();
          submitRunAnswer(idx);
        }
      } else if (
        (state.status === "won" || state.status === "lost") &&
        e.key === "Enter"
      ) {
        e.preventDefault();
        engine.reset();
        engine.start();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, state.status, state.pendingQuestion, answerReview, submitRunAnswer]);

  const bossPct = Math.max(
    0,
    Math.min(100, Math.round((state.bossHp / Math.max(1, state.bossMaxHp)) * 100))
  );
  const specialReady = state.specialCharge >= state.specialChargeMax;
  const pending = state.pendingQuestion;

  return (
    <div
      ref={arenaRef}
      className={
        isFullscreen
          ? "flex h-screen w-screen flex-col gap-3 bg-slate-950 p-3"
          : "space-y-3"
      }
      data-testid="quest-run-arena"
    >
      <dialog
        ref={reviewRef}
        aria-labelledby="run-answer-review-title"
        onCancel={(event) => event.preventDefault()}
        className="m-auto max-h-[90dvh] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-5 text-slate-100 backdrop:bg-black/75"
      >
        {answerReview ? (
          <div className="space-y-4">
            <h2 id="run-answer-review-title" className="text-lg font-bold">{answerReview.message}</h2>
            {answerReview.explanation ? <p>{answerReview.explanation}</p> : null}
            <Button autoFocus className="min-h-11" onKeyDown={(event) => event.stopPropagation()} onClick={finishReview}>
              {state.status === "running" ? "Continue from this gate" : "See run result"}
            </Button>
          </div>
        ) : null}
      </dialog>

      {/* Arcade Top Status & Reset HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/95 px-4 py-3 text-slate-100 shadow-lg">
        {/* Hero Hearts + Streak + Special Charge */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 p-1">
              <Image
                src={character.portraitPath}
                alt={character.name}
                width={36}
                height={36}
                unoptimized
                style={{ imageRendering: "pixelated" }}
                className="h-8 w-8 object-contain"
              />
            </div>
            <div>
              <p className="text-xs font-bold leading-tight text-white">
                {character.name}
              </p>
              <div
                className="mt-0.5 flex items-center gap-1 text-sm"
                aria-label={`${state.hearts} of ${state.maxHearts} hearts`}
              >
                {Array.from({ length: state.maxHearts }).map((_, i) => (
                  <span
                    key={i}
                    className={
                      i < state.hearts ? "text-rose-400" : "text-slate-600"
                    }
                  >
                    ♥
                  </span>
                ))}
              </div>
            </div>
          </div>

          {state.streak > 1 ? (
            <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
              Combo x{state.streak}
            </span>
          ) : null}

          {/* Special Move Charge Indicator / Trigger */}
          <button
            type="button"
            disabled={!specialReady || state.status !== "running"}
            onClick={() => engine.triggerChargedSpecial()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-all ${
              specialReady && state.status === "running"
                ? "animate-pulse border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.5)] hover:bg-amber-300"
                : "border-slate-700 bg-slate-800/80 text-slate-300 opacity-85"
            }`}
            title="Land 2 hits to charge your Special Move question!"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {specialReady
                ? `★ ${engine.getSpecialName()} Ready! [Q]`
                : `Special ${state.specialCharge}/${state.specialChargeMax}`}
            </span>
          </button>
        </div>

        {/* Kalaban Boss XP Bar + Reset Scene */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[180px] space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-rose-300">
                Kalaban: {boss.name}
              </span>
              <span className="font-mono font-bold text-white">
                {state.bossHp}/{state.bossMaxHp} XP
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${boss.name} XP`}
              aria-valuemin={0}
              aria-valuemax={state.bossMaxHp}
              aria-valuenow={state.bossHp}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
            >
              <div
                className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-300"
                style={{ width: `${bossPct}%` }}
              />
            </div>
          </div>

          <SfxToggleButton className="border-slate-700 bg-slate-800 text-xs text-slate-200 hover:bg-slate-700" />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReducedMotion((v) => !v)}
            className="border-slate-700 bg-slate-800 text-xs text-slate-200 hover:bg-slate-700"
          >
            {reducedMotion ? "Motion: Reduced" : "Motion: Full"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => engine.reset()}
            className="border-amber-400/50 bg-amber-400/10 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Scene [R]</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="border-slate-700 bg-slate-800 text-xs text-slate-200 hover:bg-slate-700"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fullscreen</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Main 2D Mario x Flappy Phaser Viewport + Interactive Overlays */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-slate-700/80 bg-[#162b4d] shadow-2xl ${
          isFullscreen ? "min-h-0 flex-1" : ""
        }`}
      >
        <div
          ref={containerRef}
          className={`flex w-full items-center justify-center [&_canvas]:!h-full [&_canvas]:!w-full [&_canvas]:object-fill ${
            isFullscreen ? "h-full" : "h-[clamp(360px,calc(100dvh-260px),680px)]"
          }`}
          aria-label={`${worldTitle} 2D Mario Flappy educational run`}
        />

        {/* Ready-to-Start Overlay */}
        {state.status === "ready" ? (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/55 px-6 text-center backdrop-blur-[2px]">
            <div className="pointer-events-auto max-w-md space-y-3 rounded-2xl border border-white/15 bg-slate-900/92 p-6 shadow-2xl">
              <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                Arcade Sky Run · Practice Mode
              </p>
              <h3 className="text-xl font-extrabold text-white sm:text-2xl">
                Flap past pipes &amp; strike {boss.name}!
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                Hit blue <strong>[?]</strong> blocks for quick 1-hit questions (
                <span className="text-sky-300">-{EASY_HIT_DAMAGE} XP</span>), or
                golden <strong>[★]</strong> blocks for a Hard Question that
                unleashes{" "}
                <strong className="text-amber-300">
                  {engine.getSpecialName()} (-{SPECIAL_HIT_DAMAGE} XP)
                </strong>
                !
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Button
                  type="button"
                  onClick={() => {
                    engine.start();
                    sceneRef.current?.triggerFlapFromUi();
                  }}
                  className="bg-amber-400 font-bold text-slate-950 hover:bg-amber-300"
                >
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span>Start Sky Run [Space]</span>
                </Button>
                {onBackToExplore ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onBackToExplore}
                    className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                  >
                    Explore Map Instead
                  </Button>
                ) : null}
              </div>
              {!canvasReady ? (
                <p className="text-[11px] text-slate-400">
                  Loading pixel sprites...
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* POP-UP QUESTION OVERLAY (? One-Hit Strike / ★ Hard Special Move!) */}
        {state.status === "question" && pending ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              pending.difficulty === "hard"
                ? "Special move hard question"
                : "Pop-up strike question"
            }
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
          >
            <div
              className={`w-full max-w-md rounded-2xl border-2 p-5 shadow-2xl transition-all sm:p-6 ${
                pending.difficulty === "hard"
                  ? "border-amber-400 bg-gradient-to-b from-amber-950/95 via-slate-900/98 to-slate-950 shadow-[0_0_50px_rgba(251,191,36,0.35)]"
                  : "border-sky-400 bg-gradient-to-b from-slate-900/98 to-slate-950 shadow-[0_0_40px_rgba(56,189,248,0.25)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${
                    pending.difficulty === "hard"
                      ? "bg-amber-400 text-slate-950"
                      : "bg-sky-400 text-slate-950"
                  }`}
                >
                  {pending.difficulty === "hard"
                    ? `★ SPECIAL MOVE · -${SPECIAL_HIT_DAMAGE} XP`
                    : `? ONE-HIT STRIKE · -${EASY_HIT_DAMAGE} XP`}
                </span>
                <span className="font-mono text-xs text-slate-300">
                  {pending.topic}
                </span>
              </div>

              {pending.difficulty === "hard" ? (
                <p className="mt-2.5 text-xs font-semibold text-amber-300">
                  Answer in one hit to unleash {character.name}&apos;s{" "}
                  <strong>{engine.getSpecialName()}</strong>!
                </p>
              ) : (
                <p className="mt-2.5 text-xs text-slate-300">
                  Answer in one hit to strike {boss.name}!
                </p>
              )}

              <h3 className="mt-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {pending.prompt}
              </h3>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {pending.options.map((opt, idx) => (
                  <button
                    key={`${pending.id}-${idx}`}
                    type="button"
                    onClick={() => submitRunAnswer(idx)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-sm font-bold text-white transition-all hover:-translate-y-0.5 ${
                      pending.difficulty === "hard"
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
                Tap an answer or press keys [1] – [4]
              </p>
            </div>
          </div>
        ) : null}

        {/* Victory / Defeat End Overlay with Instant Reset */}
        {state.status === "won" || state.status === "lost" ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-center backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/15 bg-slate-900/95 p-6 shadow-2xl">
              <span
                className={`inline-block rounded-full px-3 py-1 font-mono text-xs font-bold ${
                  state.status === "won"
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-rose-400 text-slate-950"
                }`}
              >
                {state.status === "won" ? "VICTORY!" : "TRY AGAIN"}
              </span>

              <h3 className="text-2xl font-extrabold text-white">
                {state.status === "won"
                  ? `${boss.name}'s XP reached 0!`
                  : `${character.name} ran out of hearts`}
              </h3>

              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs">
                <div>
                  <p className="text-slate-400">One-Hit Strikes</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-white">
                    {state.correctAnswers}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Special Moves</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-amber-300">
                    {state.specialsUsed}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Best Streak</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-emerald-300">
                    x{state.bestStreak}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => {
                    engine.reset();
                    engine.start();
                  }}
                  className="bg-amber-400 font-bold text-slate-950 hover:bg-amber-300"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Reset &amp; Play Again [Enter]</span>
                </Button>
                {onBackToExplore ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onBackToExplore}
                    className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                  >
                    Return to Quest Map
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Live Battle Event Banner + Touch / Desktop Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs text-slate-300">
        <div role="status" className="min-h-[1.25rem]">
          {state.lastEvent ? (
            <span>
              <strong
                className={
                  state.lastEvent.type === "special"
                    ? "text-amber-300"
                    : state.lastEvent.type === "strike"
                      ? "text-emerald-300"
                      : "text-rose-300"
                }
              >
                {state.lastEvent.message}
              </strong>
              {state.lastEvent.explanation
                ? ` (${state.lastEvent.explanation})`
                : ""}
            </span>
          ) : (
            <span>
              Controls: <strong>Space / W / Up / Tap</strong> to flap ·{" "}
              <strong>[1–4]</strong> answer pop-ups · <strong>[Q]</strong>{" "}
              charged Special Move · <strong>[R]</strong> reset scene
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => sceneRef.current?.triggerFlapFromUi()}
            disabled={state.status === "question"}
            className="bg-sky-500 font-bold text-slate-950 hover:bg-sky-400"
          >
            Flap / Jump
          </Button>
        </div>
      </div>
    </div>
  );
}
