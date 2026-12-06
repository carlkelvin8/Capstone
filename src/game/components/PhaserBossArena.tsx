"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import type { BossBattlePresentationConfig } from "../adapters/AssessmentBattleAdapter";
import type { BossBattleScene } from "../scenes/BossBattleScene";

export type BossBattleFeedbackEvent =
  | { seq: number; type: "correct"; label?: string }
  | { seq: number; type: "incorrect"; label?: string }
  | { seq: number; type: "complete"; passed: boolean };

interface PhaserBossArenaProps {
  config: BossBattlePresentationConfig;
  bossHp: number;
  studentHp: number;
  latestEvent: BossBattleFeedbackEvent | null;
}

export function PhaserBossArena({
  config,
  bossHp,
  studentHp,
  latestEvent,
}: PhaserBossArenaProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BossBattleScene | null>(null);
  const lastEventSeqRef = useRef<number>(0);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }
    return false;
  });
  const [canvasReady, setCanvasReady] = useState(false);
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);

  const bossPercent = Math.max(
    0,
    Math.min(100, Math.round((bossHp / Math.max(1, config.bossMaxHp)) * 100))
  );
  const studentPercent = Math.max(
    0,
    Math.min(100, Math.round((studentHp / Math.max(1, config.studentMaxHp)) * 100))
  );

  useEffect(() => {
    let cancelled = false;
    let gameInstance: { destroy: (removeCanvas: boolean) => void } | null = null;

    async function mountPhaser() {
      const container = containerRef.current;
      if (!container) return;

      // Fallback cleanly to accessible portrait stage when running headless/jsdom
      if (
        typeof document === "undefined" ||
        (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))
      ) {
        setCanvasUnavailable(true);
        return;
      }

      try {
        const [{ default: Phaser }, { BossBattleScene: SceneClass }] =
          await Promise.all([
            import("phaser"),
            import("../scenes/BossBattleScene"),
          ]);

        if (cancelled || !containerRef.current) return;

        const scene = new SceneClass({
          character: config.character,
          boss: config.boss,
          bossName: config.bossName,
          bossHp,
          bossMaxHp: config.bossMaxHp,
          studentHp,
          studentMaxHp: config.studentMaxHp,
          reducedMotion,
          onReady: () => {
            if (!cancelled) setCanvasReady(true);
          },
        });

        sceneRef.current = scene;

        gameInstance = new Phaser.Game({
          type: Phaser.CANVAS,
          parent: container,
          width: 720,
          height: 340,
          backgroundColor: "#0f172a",
          pixelArt: true,
          roundPixels: true,
          scale: {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH,
          },
          scene: [scene],
        });
      } catch {
        if (!cancelled) {
          setCanvasUnavailable(true);
        }
      }
    }

    mountPhaser();

    return () => {
      cancelled = true;
      sceneRef.current = null;
      if (gameInstance) {
        gameInstance.destroy(true);
        gameInstance = null;
      }
    };
    // Mount once per character/boss combination; live HP & events flow via props/methods below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.character.slug, config.boss.slug]);

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    if (!latestEvent || !canvasReady || latestEvent.seq === lastEventSeqRef.current) return;
    lastEventSeqRef.current = latestEvent.seq;

    if (latestEvent.type === "correct") {
      sceneRef.current?.playCorrectAnswerEvent(latestEvent.label ?? "Nice Answer!");
    } else if (latestEvent.type === "incorrect") {
      sceneRef.current?.playIncorrectAnswerEvent(latestEvent.label ?? "Shield Hit!");
    } else if (latestEvent.type === "complete") {
      sceneRef.current?.playCompletionEvent(latestEvent.passed);
    }
  }, [latestEvent, canvasReady]);

  const showStaticFallback = canvasUnavailable || !canvasReady;

  return (
    <div
      className={`quest-battle-arena boss-theme-${config.boss.slug} overflow-hidden rounded-xl border bg-slate-950 text-slate-50 shadow-sm`}
      data-testid="boss-battle-arena"
      data-character-slug={config.character.slug}
      data-boss-slug={config.boss.slug}
    >
      {latestEvent?.type === "correct" ? (
        <p className="border-b border-sky-800/60 bg-sky-950/80 px-4 py-2 text-sm font-semibold text-sky-100">
          Guardian shield shattered
        </p>
      ) : null}

      {/* Top Battle HUD */}
      <div className="quest-battle-arena__hud grid grid-cols-1 gap-3 border-b border-slate-800 bg-slate-900/90 px-3 py-3 sm:grid-cols-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 p-1">
            <Image
              src={config.character.portraitPath}
              alt={`${config.character.name} portrait`}
              width={40}
              height={40}
              unoptimized
              style={{ imageRendering: "pixelated" }}
              className="h-9 w-9 object-contain"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 flex-col items-start gap-0.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-1">
              <span className="max-w-full break-words font-semibold sm:truncate" title={config.character.name}>
                {config.character.name}
              </span>
              <span className="tabular-nums text-emerald-300">
                {studentHp}/{config.studentMaxHp} HP
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Challenger health"
              aria-valuemin={0}
              aria-valuemax={config.studentMaxHp}
              aria-valuenow={studentHp}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
            >
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${studentPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex min-w-0 flex-col items-start gap-0.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-1">
              <span className="tabular-nums text-rose-300">
                {bossHp}/{config.bossMaxHp} HP
              </span>
              <span className="max-w-full break-words font-semibold sm:truncate" title={config.bossName}>
                {config.bossName}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${config.bossName} health`}
              aria-valuemin={0}
              aria-valuemax={config.bossMaxHp}
              aria-valuenow={bossHp}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
            >
              <div
                className="h-full bg-rose-500 transition-all duration-300"
                style={{ width: `${bossPercent}%` }}
              />
            </div>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 p-1">
            <Image
              src={config.boss.portraitPath}
              alt={`${config.bossName} portrait`}
              width={40}
              height={40}
              unoptimized
              style={{ imageRendering: "pixelated" }}
              className="h-9 w-9 object-contain"
            />
          </div>
        </div>
      </div>

      {/* Interactive Phaser Stage + Accessible Fallback */}
      <div className="quest-battle-arena__stage relative h-72 w-full bg-slate-950 sm:h-[21.25rem]">
        <div key={config.boss.slug} className="rpg-boss-intro" aria-hidden="true"><span>{config.subjectLabel} guardian</span><strong>{config.bossName}</strong></div>
        <div
          ref={containerRef}
          className="quest-battle-arena__canvas h-full w-full"
          aria-label={`${config.character.name} versus ${config.bossName} battle arena`}
        />

        {showStaticFallback ? (
          <div className="quest-battle-arena__fallback absolute inset-0 flex items-end justify-around bg-gradient-to-b from-slate-900 to-slate-950 px-6 pb-6">
            <div className="flex flex-col items-center gap-1">
              <Image
                src={config.character.poses.idle}
                alt={`${config.character.name} stance`}
                width={108}
                height={108}
                unoptimized
                style={{ imageRendering: "pixelated" }}
                className="h-28 w-28 object-contain"
              />
              <Badge variant="outline" className="border-slate-700 text-slate-200">
                {config.character.attackStyle.label}
              </Badge>
            </div>
            <div className="mb-12 text-xs font-semibold uppercase tracking-widest text-slate-400">
              {config.subjectLabel}
            </div>
            <div className="flex flex-col items-center gap-1">
              <Image
                src={config.boss.poses.idle}
                alt={`${config.bossName} stance`}
                width={136}
                height={136}
                unoptimized
                style={{ imageRendering: "pixelated" }}
                className="h-36 w-36 object-contain"
              />
              <Badge variant="outline" className="border-slate-700 text-slate-200">
                {config.bossName}
              </Badge>
            </div>
          </div>
        ) : null}

        <div className="absolute right-3 top-2 flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setReducedMotion((prev) => !prev)}
            className="h-7 bg-slate-900/75 px-2.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            {reducedMotion ? "Motion: Reduced" : "Motion: Full"}
          </Button>
        </div>
      </div>
    </div>
  );
}
