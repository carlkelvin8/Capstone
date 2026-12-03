"use client";

import { OpenWorldArena } from "@/game/open-world/OpenWorldArena";
import type { PlayableCharacterDefinition } from "@/modules/characters/registry";
import { PageHeader } from "@/shared/ui/page-header";

interface OpenWorldClientProps {
  character: PlayableCharacterDefinition;
}

export function OpenWorldClient({ character }: OpenWorldClientProps) {
  return (
    <div className="space-y-3">
      <PageHeader
        title="Astral Frontier: Open World Quest"
        description="Explore one seamless MMORPG map! Pull trees, break rocks, follow the monster compass N/E/S/W, and answer directional shrine & monster questions."
      />
      <OpenWorldArena character={character} />
    </div>
  );
}
