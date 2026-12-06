"use client";

import Image from "next/image";
import * as QuizDialog from "@radix-ui/react-dialog";
import {
  Compass,
  Flame,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Swords,
  Trees,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
} from "react";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import { SfxToggleButton } from "@/game/audio/SfxToggleButton";
import { Button } from "@/shared/ui/button";
import { OpenWorldEngine } from "./engine";
import type { OpenWorldScene } from "./OpenWorldScene";
import { QUARRY_BRIDGE, WORLD_HEIGHT, WORLD_WIDTH } from "./world-data";

interface OpenWorldArenaProps {
  character: PlayableCharacterDefinition;
}

export function OpenWorldArena({ character }: OpenWorldArenaProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<OpenWorldScene | null>(null);

  const [startup, setStartup] = useState<"loading" | "ready" | "failed">("loading");
  const [startupAttempt, setStartupAttempt] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const engine = useMemo(() => new OpenWorldEngine(), []);
  const state = useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    engine.getState
  );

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

  useEffect(() => {
    let cancelled = false;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;

    const timeout = window.setTimeout(() => {
      if (!cancelled) setStartup("failed");
    }, 15000);

    async function mount() {
      const Phaser = await import("phaser");
      const { OpenWorldScene: SceneClass, VIEW_HEIGHT, VIEW_WIDTH } = await import(
        "./OpenWorldScene"
      );

      if (cancelled || !containerRef.current) return;

      const scene = new SceneClass({
        engine,
        character,
        onReady: () => {
          window.clearTimeout(timeout);
          if (!cancelled) setStartup("ready");
        },
      });
      sceneRef.current = scene;

      game = new Phaser.Game({
        type: startupAttempt === 0 ? Phaser.AUTO : Phaser.CANVAS,
        parent: containerRef.current,
        width: VIEW_WIDTH,
        height: VIEW_HEIGHT,
        backgroundColor: "#142c24",
        pixelArt: true,
        roundPixels: true,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
        },
        scene: [scene],
      });
    }

    void mount().catch(() => {
      window.clearTimeout(timeout);
      if (!cancelled) setStartup("failed");
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      sceneRef.current = null;
      if (game) {
        game.destroy(true);
        game = null;
      }
    };
  }, [character, engine, startupAttempt]);

  const [feedback, setFeedback] = useState<{
    correct: boolean;
    explanation: string;
    correctAnswer: string;
    canContinue: boolean;
  } | null>(null);

  const focusFirstAnswer = useCallback((button: HTMLButtonElement | null) => {
    button?.focus();
  }, []);
  const focusFeedback = useCallback((button: HTMLButtonElement | null) => {
    button?.focus();
  }, []);

  const submitAnswer = useCallback((index: number) => {
    const encounter = engine.getState().encounter;
    if (!encounter) return;
    const result = engine.answerEncounter(index);
    setFeedback({
      correct: result.correct,
      explanation: encounter.question.explanation,
      correctAnswer: encounter.question.options[encounter.question.correctIndex] ?? "",
      canContinue: result.continueMonster,
    });
  }, [engine]);

  const quizOpen = Boolean(state.encounter || feedback);
  useEffect(() => {
    sceneRef.current?.setModalOpen(quizOpen);
  }, [quizOpen]);

  // Keyboard shortcuts for answering encounter questions (1-4) and Reset (R)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.closest("input, textarea, select, [contenteditable]"))) {
        return;
      }

      if (feedback) return;

      if (state.encounter) {
        if (["1", "2", "3", "4"].includes(e.key)) {
          e.preventDefault();
          const idx = Number(e.key) - 1;
          if (idx < state.encounter.question.options.length) {
            submitAnswer(idx);
          }

        }
        return;
      }

      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        engine.reset();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, feedback, state.encounter, submitAnswer]);

  const movementPointer = useRef<number | null>(null);
  const joystickKnob = useRef<HTMLSpanElement | null>(null);
  const updateJoystick = (event: PointerEvent<HTMLDivElement>) => {
    if (movementPointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const radius = bounds.width * 0.31;
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    const distance = Math.hypot(x, y);
    const ratio = Math.min(distance / radius, 1);
    const strength = Math.max(0, (ratio - 0.15) / 0.85);
    sceneRef.current?.setVirtualMove(
      distance ? x / distance * strength : 0,
      distance ? y / distance * strength : 0
    );
    if (joystickKnob.current && distance) {
      joystickKnob.current.style.transform = `translate(${x / distance * ratio * radius}px, ${y / distance * ratio * radius}px)`;
    } else if (joystickKnob.current) {
      joystickKnob.current.style.transform = "";
    }
  };
  const startMove = (event: PointerEvent<HTMLButtonElement>, dx: number, dy: number) => {
    if (event.button !== 0 || movementPointer.current !== null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    movementPointer.current = event.pointerId;
    sceneRef.current?.setVirtualMove(dx, dy);
  };

  const stopMove = (event: PointerEvent<HTMLElement>) => {
    if (movementPointer.current !== event.pointerId) return;
    movementPointer.current = null;
    if (joystickKnob.current) joystickKnob.current.style.transform = "";
    sceneRef.current?.setVirtualMove(0, 0);
  };

  return (
    <div
      ref={arenaRef}
      className={
        isFullscreen
          ? "flex h-screen w-screen flex-col gap-2.5 bg-slate-950 p-3"
          : "space-y-3"
      }
      data-testid="open-world-arena"
    >
      {/* Top MMORPG HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/80 bg-slate-900/95 px-4 py-2.5 text-slate-100 shadow-lg">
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

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 text-amber-200">
              <Swords className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Power: <strong>{state.attackDamage} DMG</strong>
            </span>
            <span className="rounded-md border border-orange-400/40 bg-orange-500/15 px-2.5 py-1 text-orange-200">
              <Flame className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Streak: <strong>{state.correctStreak}</strong>
            </span>
            <span className="rounded-md border border-lime-500/30 bg-lime-500/10 px-2.5 py-1 text-lime-200">
              👹 Goblins: <strong>{state.goblinsDefeated}/{state.totalGoblins}</strong>
            </span>
            <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-rose-200">
              ⚔ Bosses: <strong>{state.monstersDefeated}/{state.totalMonsters}</strong>
            </span>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-200">
              🪵 <strong>{state.wood}</strong> · 🪨 <strong>{state.stone}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SfxToggleButton className="border-slate-700 bg-slate-800 text-xs text-slate-200 hover:bg-slate-700" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => engine.reset()}
            className="border-amber-400/50 bg-amber-400/10 text-xs font-semibold text-amber-200 hover:bg-amber-400/20"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset [R]</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void toggleFullscreen()}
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

      {/* Storyline & Active Quest Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-gradient-to-r from-slate-900/95 via-slate-900/90 to-amber-950/35 px-4 py-2.5 text-xs text-slate-200 shadow-md">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
              style={{
                borderColor: `${state.activeChapter.color}66`,
                color: state.activeChapter.color,
                backgroundColor: `${state.activeChapter.color}18`,
              }}
            >
              {state.activeChapter.title}
            </span>
            <span className="font-mono text-[11px] text-slate-300">
              Goblins: <strong>{state.activeChapter.goblinsDefeated}/9</strong> · Boss:{" "}
              <strong>{state.activeChapter.bossName}</strong>
            </span>
            {state.questTarget ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                <Compass className="h-3 w-3" aria-hidden="true" />
                {state.questTarget.arrow}{" "}
                {state.questTarget.kind === "monster"
                  ? `BOSS (10/10)`
                  : `Goblin (${state.questTarget.stepNumber}/10)`}{" "}
                · {state.questTarget.distanceMeters}m
              </span>
            ) : null}
          </div>
          <p className="text-xs font-medium text-amber-100/95">
            {state.activeChapter.storylineText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {state.chapters.map((ch) => {
            const isActive = ch.direction === state.activeChapter.direction;
            return (
              <button
                key={ch.direction}
                type="button"
                disabled={ch.bossDefeated}
                onClick={() => engine.selectChapter(ch.direction)}
                className={`rounded-lg border px-2 py-1 font-mono text-[10px] font-bold uppercase transition-colors ${
                  ch.bossDefeated
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 line-through opacity-70"
                    : isActive
                    ? "border-amber-400 bg-amber-400 text-slate-950"
                    : "border-slate-700 bg-slate-800/80 text-slate-300 hover:border-amber-400/60 hover:text-white"
                }`}
              >
                {ch.direction}
              </button>
            );
          })}

          {state.activeChapter.direction === "east" && !state.activeChapter.bossDefeated ? (
            <p className="rounded-lg bg-sky-950 px-3 py-2 text-sm text-sky-100">
              {state.activeChapter.goblinsDefeated < QUARRY_BRIDGE.stones
                ? `Quarry bridge: ${state.activeChapter.goblinsDefeated}/${QUARRY_BRIDGE.stones} stones restored.`
                : "Bridge open. Cross the ravine to reach the Knowledge Golem."}
            </p>
          ) : null}

          {state.activeChapter.direction !== "east" && !state.activeChapter.bossDefeated ? (
            <Button
              type="button"
              size="sm"
              onClick={() => engine.challengeBossNow(state.activeChapter.direction)}
              className="ml-1 bg-rose-500 text-xs font-bold text-white shadow-md hover:bg-rose-400"
            >
              <Swords className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Challenge Boss Now</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Monster Direction Compass Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/25 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-200">
        <span className="inline-flex items-center gap-1.5 font-mono font-bold uppercase tracking-wider text-amber-300">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          Monster Compass:
        </span>
        {state.compass.map((entry) => (
          <span
            key={entry.monsterId}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
              entry.defeated
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 line-through opacity-75"
                : "border-rose-500/35 bg-rose-500/10 text-rose-100"
            }`}
          >
            <span className="text-sm font-bold text-amber-300">
              {entry.defeated ? "✓" : entry.arrow}
            </span>
            <span className="uppercase text-slate-300">{entry.direction}</span>
            <span className="font-semibold">{entry.name}</span>
            {!entry.defeated ? (
              <span className="text-amber-200">({entry.distanceMeters}m)</span>
            ) : null}
          </span>
        ))}
      </div>

      {/* Main Open-World Viewport */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-amber-400/35 bg-[#0f231d] shadow-[0_0_45px_rgba(15,23,42,0.85)] ${
          isFullscreen ? "min-h-0 flex-1" : ""
        }`}
      >
        <div
          ref={containerRef}
          className={`flex w-full items-center justify-center [&_canvas]:!h-full [&_canvas]:!w-full [&_canvas]:object-fill ${
            isFullscreen ? "h-full" : "h-[clamp(300px,68dvh,560px)] lg:h-[clamp(380px,calc(100dvh-290px),680px)]"
          }`}
          aria-label="MMORPG Single-Map Open World Quest"
        />

        {/* Top-Left Live Biome Zone Banner */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 shadow-lg backdrop-blur-md">
          <p
            className="font-mono text-[10px] font-bold uppercase tracking-widest"
            style={{ color: state.currentZone.color }}
          >
            {state.currentZone.subtitle}
          </p>
          <p className="text-sm font-extrabold tracking-tight text-white">
            {state.currentZone.name}
          </p>
        </div>

        {startup !== "ready" ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950/90 p-4 text-center text-sm text-slate-100">
            {startup === "loading" ? (
              <p role="status">Loading Animonia…</p>
            ) : (
              <>
                <p role="alert">Animonia could not start. Try again with compatibility graphics.</p>
                <Button type="button" onClick={() => {
                  setStartup("loading");
                  setStartupAttempt((attempt) => attempt + 1);
                }}>
                  Retry game
                </Button>
              </>
            )}
          </div>
        ) : null}

        {/* Top-Right Mini-Map */}
        <div
          className="pointer-events-none absolute right-3 top-3 z-10 h-20 w-24 overflow-hidden sm:h-28 sm:w-36 rounded-xl border border-amber-300/35 bg-slate-950/85 p-1 shadow-lg backdrop-blur-sm"
          aria-label="World mini-map"
        >
          <div className="relative h-full w-full rounded-lg bg-[#153127]">
            {/* Cardinal roads */}
            <div className="absolute left-1/2 top-1 bottom-1 w-1 -translate-x-1/2 bg-slate-500/45" />
            <div className="absolute top-1/2 left-1 right-1 h-1 -translate-y-1/2 bg-slate-500/45" />
            {/* Shrines */}
            {engine.getShrines().map((s) => (
              <span
                key={s.id}
                style={{
                  left: `${(s.x / WORLD_WIDTH) * 100}%`,
                  top: `${(s.y / WORLD_HEIGHT) * 100}%`,
                }}
                className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  s.cleared ? "bg-amber-300" : "bg-sky-400"
                }`}
              />
            ))}
            {/* Monsters */}
            {engine.getMonsters().map((m) =>
              m.defeated ? null : (
                <span
                  key={m.id}
                  style={{
                    left: `${(m.x / WORLD_WIDTH) * 100}%`,
                    top: `${(m.y / WORLD_HEIGHT) * 100}%`,
                  }}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-rose-500 ring-2 ring-rose-300/60"
                />
              )
            )}
            {/* Active Quest Target */}
            {state.questTarget ? (
              <span
                style={{
                  left: `${(state.questTarget.x / WORLD_WIDTH) * 100}%`,
                  top: `${(state.questTarget.y / WORLD_HEIGHT) * 100}%`,
                }}
                className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-amber-300/80"
              />
            ) : null}
            {/* Hero */}
            <span
              style={{
                left: `${(state.heroX / WORLD_WIDTH) * 100}%`,
                top: `${(state.heroY / WORLD_HEIGHT) * 100}%`,
              }}
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 ring-2 ring-white"
            />
          </div>
        </div>

        {/* Touch / Mouse Controls Overlay */}
        <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-10 flex items-end justify-between gap-3">
          <div
            role="group"
            aria-label="Touch movement joystick"
            className="pointer-events-auto relative hidden size-28 shrink-0 touch-none select-none items-center justify-center rounded-full border-2 border-slate-300/50 bg-slate-950/80 [@media(any-pointer:coarse)]:flex md:size-32"
            onPointerDown={(event) => {
              if (event.button !== 0 || movementPointer.current !== null) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              movementPointer.current = event.pointerId;
              updateJoystick(event);
            }}
            onPointerMove={updateJoystick}
            onPointerUp={stopMove}
            onPointerCancel={stopMove}
            onLostPointerCapture={stopMove}
          >
            <span ref={joystickKnob} aria-hidden="true" className="pointer-events-none size-12 rounded-full border-2 border-white/75 bg-slate-500 shadow-lg md:size-14" />
          </div>

          {/* Compact D-pad */}
          <div className="pointer-events-auto grid grid-cols-3 [@media(any-pointer:coarse)]:hidden gap-1 rounded-xl border border-white/10 bg-slate-950/70 p-1.5 backdrop-blur-sm">
            <span />
            <button
              type="button"
              aria-label="Move North"
              onPointerDown={(event) => startMove(event, 0, -1)}
              onPointerUp={stopMove}
              onPointerCancel={stopMove}
              onLostPointerCapture={stopMove}
              className="h-12 w-12 touch-none rounded-md bg-slate-800/90 text-xs font-bold text-slate-100 hover:bg-slate-700"
            >
              ↑
            </button>
            <span />
            <button
              type="button"
              aria-label="Move West"
              onPointerDown={(event) => startMove(event, -1, 0)}
              onPointerUp={stopMove}
              onPointerCancel={stopMove}
              onLostPointerCapture={stopMove}
              className="h-12 w-12 touch-none rounded-md bg-slate-800/90 text-xs font-bold text-slate-100 hover:bg-slate-700"
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Move South"
              onPointerDown={(event) => startMove(event, 0, 1)}
              onPointerUp={stopMove}
              onPointerCancel={stopMove}
              onLostPointerCapture={stopMove}
              className="h-12 w-12 touch-none rounded-md bg-slate-800/90 text-xs font-bold text-slate-100 hover:bg-slate-700"
            >
              ↓
            </button>
            <button
              type="button"
              aria-label="Move East"
              onPointerDown={(event) => startMove(event, 1, 0)}
              onPointerUp={stopMove}
              onPointerCancel={stopMove}
              onLostPointerCapture={stopMove}
              className="h-12 w-12 touch-none rounded-md bg-slate-800/90 text-xs font-bold text-slate-100 hover:bg-slate-700"
            >
              →
            </button>
          </div>

          <div className="flex min-w-0 flex-col items-end gap-2">
          <Button
            type="button"
            onClick={() => sceneRef.current?.triggerJump()}
            className="pointer-events-auto min-h-12 touch-manipulation rounded-full border border-sky-200/60 bg-sky-700 px-5 font-bold text-white hover:bg-sky-600"
          >
            Jump
          </Button>
          {state.nearestPrompt && !state.encounter ? (
            <Button
              type="button"
              onClick={() => sceneRef.current?.triggerInteract()}
              className="pointer-events-auto h-auto min-h-11 max-w-full whitespace-normal bg-amber-400 font-bold text-slate-950 shadow-xl hover:bg-amber-300"
            >
              <Trees className="h-4 w-4" aria-hidden="true" />
              <span>[E] {state.nearestPrompt}</span>
            </Button>
          ) : null}
          </div>
        </div>

        <QuizDialog.Root
          open={quizOpen}
          onOpenChange={(open) => {
            if (!open && !feedback) engine.closeEncounter();
          }}
        >
          <QuizDialog.Overlay className="fixed inset-0 z-40 bg-slate-950/80" />
          <QuizDialog.Content
            onPointerDownOutside={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => {
              if (feedback) event.preventDefault();
            }}
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-amber-400/80 bg-slate-950 p-4 text-slate-100 shadow-2xl sm:p-6"
          >
            <QuizDialog.Title className="mb-3 text-lg font-bold text-white">
              {feedback ? (feedback.correct ? "Correct!" : "Review your answer") : state.encounter?.title}
            </QuizDialog.Title>
            {feedback ? (
              <div className="space-y-4 text-base leading-relaxed">
                <p><strong>Correct answer</strong> {feedback.correctAnswer}</p>
                <p>{feedback.explanation}</p>
                {!feedback.correct && feedback.canContinue ? (
                  <p className="rounded-lg bg-amber-400/10 p-3 text-amber-100">
                    Use the reasoning above to work through this question again.
                  </p>
                ) : null}
                <Button
                  ref={focusFeedback}
                  type="button"
                  className="min-h-11 w-full sm:w-auto"
                  onClick={() => setFeedback(null)}
                >
                  {feedback.canContinue ? (feedback.correct ? "Next question" : "Try again") : "Return to the world"}
                </Button>
              </div>
            ) : state.encounter ? (
              <>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-amber-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {state.encounter.title}
                </span>
                <span className="font-mono text-[11px] uppercase text-slate-400">
                  {state.encounter.direction}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {state.encounter.subtitle}
              </p>
              {state.encounter.storyBeat ? (
                <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs italic text-amber-100">
                  {state.encounter.storyBeat}
                </p>
              ) : null}
              {typeof state.encounter.bossHp === "number" &&
              typeof state.encounter.bossMaxHp === "number" ? (
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-rose-200">
                    <span>Boss HP</span>
                    <span>
                      {state.encounter.bossHp}/{state.encounter.bossMaxHp} · Strike:{" "}
                      <strong className="text-amber-300">
                        {state.encounter.currentDamage ?? state.attackDamage} DMG
                      </strong>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            (state.encounter.bossHp /
                              Math.max(1, state.encounter.bossMaxHp)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
                  <p className="mt-3 text-base font-bold leading-snug text-white sm:text-lg">
                    {state.encounter.question.prompt}
                  </p>

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {state.encounter.question.options.map((option, idx) => (
                      <button
                        key={option}
                        ref={idx === 0 ? focusFirstAnswer : undefined}
                        type="button"
                        onClick={() => submitAnswer(idx)}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-left text-sm font-semibold text-slate-100 transition-all hover:border-amber-400 hover:bg-slate-800"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-950/80 font-mono text-xs font-bold text-amber-300">
                          {idx + 1}
                        </span>
                        <span>{option}</span>
                      </button>
                    ))}
                  </div>


              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span>Press [1]–[4] or click an answer</span>
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    engine.closeEncounter();
                  }}
                  className="text-slate-300 underline hover:text-white"
                >
                  Retreat [Esc]
                </button>
              </div>
            </>
            ) : null}
          </QuizDialog.Content>
        </QuizDialog.Root>

        {/* Victory Overlay */}
        {state.victory ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <div className="max-w-md space-y-3 rounded-2xl border-2 border-emerald-400 bg-slate-900 p-6 text-center shadow-2xl">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-300">
                ★ Open World Quest Complete! ★
              </p>
              <h3 className="text-2xl font-extrabold text-white">
                All 4 Realm Monsters Defeated!
              </h3>
              <p className="text-sm text-slate-300">
                You pulled {state.treesPulled} trees, broke {state.rocksCleared} rocks,
                cleared {state.shrinesCleared}/{state.totalShrines} directional shrines,
                and conquered North, East, South, and West!
              </p>
              <Button
                type="button"
                onClick={() => engine.reset()}
                className="bg-amber-400 font-bold text-slate-950 hover:bg-amber-300"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Play Again</span>
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Event Log */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2 text-xs text-slate-300">
        <span>{state.lastMessage}</span>

        <span className="font-mono text-[11px] text-slate-400">
          Move: WASD / Arrows · Interact: [E] · Jump: [Space]
        </span>
      </div>
    </div>
  );
}
