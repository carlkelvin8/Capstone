"use client";

import { useEffect, useRef } from "react";
import type { GameEventBus } from "../managers/GameEventBus";
import type { AuthorizedGameWorldPayload } from "../types";

interface PhaserGameContainerProps {
  payload: AuthorizedGameWorldPayload;
  bus: GameEventBus;
}

export function PhaserGameContainer({ payload, bus }: PhaserGameContainerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<import("phaser").Game | null>(null);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function mountPhaser() {
      if (!containerRef.current || gameRef.current) return;

      const [
        PhaserModule,
        { BootScene },
        { PreloadScene },
        { WorldScene },
      ] = await Promise.all([
        import("phaser"),
        import("../scenes/BootScene"),
        import("../scenes/PreloadScene"),
        import("../scenes/WorldScene"),
      ]);

      if (cancelled || !containerRef.current || gameRef.current) return;

      const Phaser = (PhaserModule.default ?? PhaserModule) as typeof import("phaser");
      const game = new Phaser.Game({
        type: Phaser.AUTO,
        width: Math.max(1, Math.round(384 * containerRef.current.clientWidth / Math.max(1, containerRef.current.clientHeight))),
        height: 384,
        parent: containerRef.current,
        backgroundColor: "#e2e8f0",
        pixelArt: true,
        roundPixels: true,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
        },
        physics: {
          default: "arcade",
          arcade: {
            gravity: { x: 0, y: 780 },
            debug: false,
          },
        },
        scene: [
          new BootScene(),
          new PreloadScene(
            payload.tiledMapPath,
            bus,
            payload.selectedCharacter,
            payload.subjectName
          ),
          new WorldScene(payload, bus),
        ],
      });

      gameRef.current = game;
      // Keep the same vertical world view while expanding the camera horizontally.
      resizeObserver = new ResizeObserver(([entry]) => {
        if (!entry) return;
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          game.scale.resize(Math.max(1, Math.round(384 * width / height)), 384);
        }
      });
      resizeObserver.observe(containerRef.current);
    }

    void mountPhaser().catch(() => {
      if (!cancelled) bus.emit("world:error", { message: "The game could not load. Refresh the page to try again." });
    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [payload, bus]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-lg border bg-muted/20"
      aria-label={`${payload.worldTitle} 2D RPG game canvas`}
    />
  );
}
