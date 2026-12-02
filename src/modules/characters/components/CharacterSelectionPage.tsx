"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ErrorState } from "@/shared/ui/error-state";
import { PageHeader } from "@/shared/ui/page-header";
import { STUDENT_ROUTES } from "@/modules/student/routes";
import { selectCharacterAction } from "../actions";
import type { StoredCharacterRecord } from "../db";
import { CharacterCard } from "./CharacterCard";
import { CharacterPreview } from "./CharacterPreview";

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
    <div className="space-y-6">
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

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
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
        <CharacterPreview
          character={highlighted}
          isAlreadySaved={
            initialSelectedId === highlighted.dbId ||
            initialSelectedId === highlighted.slug
          }
          hasActiveAssessmentSession={hasActiveAssessmentSession}
          isSubmitting={isPending}
          onConfirmSelect={handleConfirm}
        />
      ) : null}
    </div>
  );
}
