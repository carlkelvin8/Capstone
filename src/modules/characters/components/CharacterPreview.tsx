"use client";

import Image from "next/image";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import type { StoredCharacterRecord } from "../db";

interface CharacterPreviewProps {
  character: StoredCharacterRecord;
  isAlreadySaved: boolean;
  hasActiveAssessmentSession: boolean;
  isSubmitting: boolean;
  onConfirmSelect: () => void;
}

export function CharacterPreview({
  character,
  isAlreadySaved,
  hasActiveAssessmentSession,
  isSubmitting,
  onConfirmSelect,
}: CharacterPreviewProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{character.name}</CardTitle>
            <CardDescription>{character.theme}</CardDescription>
          </div>
          {isAlreadySaved ? <Badge>Selected</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="flex h-48 w-48 shrink-0 items-center justify-center rounded-lg border bg-muted/20 p-3">
            <Image
              src={character.portraitPath}
              alt={`${character.name} portrait`}
              width={180}
              height={180}
              unoptimized
              priority
              style={{ imageRendering: "pixelated" }}
              className="h-44 w-44 object-contain"
            />
          </div>

          <div className="space-y-3 text-sm">
            <p className="leading-relaxed text-muted-foreground">
              {character.description}
            </p>
            <p className="text-xs text-muted-foreground">
              Battle Style: <strong className="text-foreground">{character.attackStyle.label}</strong>
            </p>
            <p className="text-xs text-muted-foreground">
              All adventurers share equal movement, fairness, and quest rewards.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            type="button"
            disabled={isSubmitting || hasActiveAssessmentSession}
            onClick={onConfirmSelect}
          >
            {isSubmitting ? "Saving Character..." : "Select Character"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
