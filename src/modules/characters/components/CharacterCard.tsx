"use client";

import Image from "next/image";
import { Badge } from "@/shared/ui/badge";
import type { StoredCharacterRecord } from "../db";

interface CharacterCardProps {
  character: StoredCharacterRecord;
  isHighlighted: boolean;
  isCurrentlySaved: boolean;
  onSelect: (character: StoredCharacterRecord) => void;
}

export function CharacterCard({
  character,
  isHighlighted,
  isCurrentlySaved,
  onSelect,
}: CharacterCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(character)}
      aria-pressed={isHighlighted}
      className={`flex flex-col items-center gap-2.5 rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        isHighlighted
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : "bg-card hover:bg-muted/40"
      }`}
    >
      <div className="relative flex h-24 w-24 items-center justify-center rounded-md bg-muted/30 p-1">
        <Image
          src={character.portraitPath}
          alt={character.name}
          width={96}
          height={96}
          unoptimized
          style={{ imageRendering: "pixelated" }}
          className="h-20 w-20 object-contain"
        />
      </div>

      <div className="w-full space-y-1 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <span className="text-sm font-semibold">{character.name}</span>
          {isCurrentlySaved ? (
            <Badge variant="secondary" className="text-[10px]">
              Active
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-2">
          {character.theme}
        </p>
      </div>
    </button>
  );
}
