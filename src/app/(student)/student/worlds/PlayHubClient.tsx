"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { Compass, Flame, Globe2 } from "lucide-react";
const OpenWorldArena = dynamic(
  () => import("@/game/open-world/OpenWorldArena").then((module) => module.OpenWorldArena),
  { loading: () => <GameLoading label="Loading Animonia…" /> }
);
const QuestRunArena = dynamic(
  () => import("@/game/quest-run/QuestRunArena").then((module) => module.QuestRunArena),
  { loading: () => <GameLoading label="Loading Sky Run…" /> }
);

function GameLoading({ label }: { label: string }) {
  return (
    <div role="status" className="grid min-h-64 place-items-center rounded-2xl border border-slate-700 bg-slate-950 text-sm text-slate-200">
      {label}
    </div>
  );
}
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";

type PlayMode = "open-world" | "sky-run" | "worlds";

interface SkyRunRealmOption {
  subjectName: string;
  worldTitle: string;
}

const REALMS: SkyRunRealmOption[] = [
  { subjectName: "Mathematics", worldTitle: "Numberland Valley" },
  { subjectName: "Science", worldTitle: "Verdant Canopy" },
  { subjectName: "English", worldTitle: "Lexicon Spire" },
];

interface PlayHubClientProps {
  character: PlayableCharacterDefinition;
  initialMode?: PlayMode;
  worldsContent: ReactNode;
}

const PLAY_MODES: readonly PlayMode[] = ["open-world", "sky-run", "worlds"];

export function PlayHubClient({
  character,
  initialMode = "open-world",
  worldsContent,
}: PlayHubClientProps) {
  const [mode, setMode] = useState<PlayMode>(initialMode);
  const [selectedRealm, setSelectedRealm] = useState<SkyRunRealmOption>(REALMS[0]!);

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const idx = PLAY_MODES.indexOf(mode);
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % PLAY_MODES.length
        : (idx - 1 + PLAY_MODES.length) % PLAY_MODES.length;
    const nextMode = PLAY_MODES[nextIdx]!;
    setMode(nextMode);
    document.getElementById(`play-tab-${nextMode}`)?.focus();
  }

  return (
    <div className="space-y-4">
      {/* Unified Mode Switcher: Open World | Sky Run | Learning Worlds */}
      <div
        role="tablist"
        aria-label="Play game modes"
        onKeyDown={handleTabKeyDown}
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/90 p-2 shadow-lg"
      >
        <button
          id="play-tab-open-world"
          type="button"
          role="tab"
          aria-selected={mode === "open-world"}
          aria-controls="play-panel-open-world"
          tabIndex={mode === "open-world" ? 0 : -1}
          onClick={() => setMode("open-world")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            mode === "open-world"
              ? "bg-amber-400 text-slate-950 shadow-md"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Open World Story</span>
        </button>

        <button
          id="play-tab-sky-run"
          type="button"
          role="tab"
          aria-selected={mode === "sky-run"}
          aria-controls="play-panel-sky-run"
          tabIndex={mode === "sky-run" ? 0 : -1}
          onClick={() => setMode("sky-run")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            mode === "sky-run"
              ? "bg-sky-400 text-slate-950 shadow-md"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Flame className="h-4 w-4" aria-hidden="true" />
          <span>Sky Run Arcade</span>
        </button>

        <button
          id="play-tab-worlds"
          type="button"
          role="tab"
          aria-selected={mode === "worlds"}
          aria-controls="play-panel-worlds"
          tabIndex={mode === "worlds" ? 0 : -1}
          onClick={() => setMode("worlds")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
            mode === "worlds"
              ? "bg-emerald-400 text-slate-950 shadow-md"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Globe2 className="h-4 w-4" aria-hidden="true" />
          <span>Learning Worlds</span>
        </button>
      </div>

      {mode === "open-world" ? (
        <div
          id="play-panel-open-world"
          role="tabpanel"
          aria-labelledby="play-tab-open-world"
        >
          <OpenWorldArena character={character} />
        </div>
      ) : null}

      {mode === "sky-run" ? (
        <div
          id="play-panel-sky-run"
          role="tabpanel"
          aria-labelledby="play-tab-sky-run"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Subject Realm:
            </span>
            {REALMS.map((realm) => {
              const active = realm.subjectName === selectedRealm.subjectName;
              return (
                <button
                  key={realm.subjectName}
                  type="button"
                  onClick={() => setSelectedRealm(realm)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {realm.subjectName} ({realm.worldTitle})
                </button>
              );
            })}
          </div>

          <QuestRunArena
            key={selectedRealm.subjectName}
            subjectName={selectedRealm.subjectName}
            worldTitle={selectedRealm.worldTitle}
            character={character}
          />
        </div>
      ) : null}

      {mode === "worlds" ? (
        <div
          id="play-panel-worlds"
          role="tabpanel"
          aria-labelledby="play-tab-worlds"
        >
          {worldsContent}
        </div>
      ) : null}
    </div>
  );
}
