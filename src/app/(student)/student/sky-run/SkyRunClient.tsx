"use client";

import { useState } from "react";
import { QuestRunArena } from "@/game/quest-run/QuestRunArena";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import { PageHeader } from "@/shared/ui/page-header";

interface SkyRunRealmOption {
  subjectName: string;
  worldTitle: string;
}

const REALMS: SkyRunRealmOption[] = [
  { subjectName: "Mathematics", worldTitle: "Numberland Valley" },
  { subjectName: "Science", worldTitle: "Verdant Canopy" },
  { subjectName: "English", worldTitle: "Lexicon Spire" },
];

interface SkyRunClientProps {
  character: PlayableCharacterDefinition;
}

export function SkyRunClient({ character }: SkyRunClientProps) {
  const [selected, setSelected] = useState<SkyRunRealmOption>(REALMS[0]!);

  return (
    <div className="space-y-3">
      <PageHeader
        title="Endless Pipe Sky Run"
        description="Standalone Flappy-style arcade practice! Fly through pipes, bump [?] and [★] blocks, and defeat the realm Kalaban."
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Subject Realm:
        </span>
        {REALMS.map((realm) => {
          const active = realm.subjectName === selected.subjectName;
          return (
            <button
              key={realm.subjectName}
              type="button"
              onClick={() => setSelected(realm)}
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
        key={selected.subjectName}
        subjectName={selected.subjectName}
        worldTitle={selected.worldTitle}
        character={character}
      />
    </div>
  );
}
