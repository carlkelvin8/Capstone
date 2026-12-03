"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ErrorState } from "@/shared/ui/error-state";
import { PageHeader } from "@/shared/ui/page-header";
import { STUDENT_ROUTES } from "@/modules/student/routes";
import { selectCharacterAction } from "../actions";
import type { StoredCharacterRecord } from "../db";
import { CharacterCard } from "./CharacterCard";
import { Button } from "@/shared/ui/button";
import Image from "next/image";
import { RpgEnvironment } from "@/shared/ui/rpg-environment";
import { CosmicVortex } from "@/shared/ui/cosmic-vortex";

interface CharacterSelectionPageProps {
  characters: StoredCharacterRecord[];
  initialSelectedId: string | null;
  hasActiveAssessmentSession: boolean;
  redirectAfterSelect?: string | null;
}

export function CharacterSelectionPage({
  characters,
  initialSelectedId,
  hasActiveAssessmentSession,
  redirectAfterSelect,
}: CharacterSelectionPageProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<StoredCharacterRecord>(
    () =>
      characters.find((c) => c.dbId === initialSelectedId || c.slug === initialSelectedId) ??
      characters[0]!
  );

  function handleConfirm() {
    if (!highlighted || hasActiveAssessmentSession || isPending) return;
    setErrorMessage(null);
    startTransition(async () => {
      const res = await selectCharacterAction(highlighted.dbId);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Unable to save character.");
        return;
      }

      const safeNext =
        redirectAfterSelect && redirectAfterSelect.startsWith("/student")
          ? redirectAfterSelect
          : STUDENT_ROUTES.worlds;
      router.push(safeNext);
      router.refresh();
    });
  }

  return (
    <div className="rpg-character-selection space-y-6" style={{ "--hero-color": highlighted?.attackStyle.effectColorHex ?? "#c9b878" } as React.CSSProperties}>
      <RpgEnvironment theme={highlighted?.slug ?? "forest"}/>
      <PageHeader
        title="Choose Your Character"
        description="Select your 2D RPG explorer before entering learning worlds. You can switch later from Account Settings."
      />

      {hasActiveAssessmentSession ? (
        <ErrorState
          title="Assessment in progress"
          message="Complete your active boss assessment before switching characters."
        />
      ) : null}

      {errorMessage ? (
        <ErrorState title="Selection notice" message={errorMessage} />
      ) : null}

      {highlighted ? <div className="rpg-character-stage" key={highlighted.slug}>
        <button type="button" aria-label="Previous character" disabled={characters.length < 2} onClick={()=>setHighlighted(characters[(characters.findIndex(c=>c.slug===highlighted.slug)-1+characters.length)%characters.length]!)}>←</button>
        <div className="rpg-character-art"><CosmicVortex accentHex={highlighted.attackStyle.effectColorHex} size="hero"/><Image src={highlighted.portraitPath} alt={`${highlighted.name} full character preview`} width={340} height={340} unoptimized priority/><span className="rpg-character-plinth"/></div>
        <div className="rpg-character-info"><p className="rpg-kicker">Your playable adventurer</p><h2>{highlighted.name}</h2><p>{highlighted.theme}</p><p>{highlighted.description}</p><span className="rpg-character-style">{highlighted.attackStyle.label}</span></div>
        <button type="button" aria-label="Next character" disabled={characters.length < 2} onClick={()=>setHighlighted(characters[(characters.findIndex(c=>c.slug===highlighted.slug)+1)%characters.length]!)}>→</button>
      </div> : <p>No playable characters are available yet.</p>}
      <div className="rpg-character-roster grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {characters.map((char) => (
          <CharacterCard
            key={char.slug}
            character={char}
            isHighlighted={highlighted.slug === char.slug}
            isCurrentlySaved={
              initialSelectedId === char.dbId || initialSelectedId === char.slug
            }
            onSelect={setHighlighted}
          />
        ))}
      </div>

      {highlighted ? (
        <div className="rpg-character-confirm"><p>All heroes share equal movement and quest rewards. Choose the one that feels like you.</p><Button disabled={isPending || hasActiveAssessmentSession} onClick={handleConfirm}>{isPending ? "Saving Character..." : "Select Character"}</Button></div>
      ) : null}
    </div>
  );
}
