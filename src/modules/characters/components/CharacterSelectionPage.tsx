"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { ErrorState } from "@/shared/ui/error-state";
import { PageHeader } from "@/shared/ui/page-header";
import { STUDENT_ROUTES } from "@/modules/student/routes";
import { selectCharacterAction } from "../actions";
import type { StoredCharacterRecord } from "../db";
import { CharacterCard } from "./CharacterCard";
import { HeroSkillShowcase } from "./HeroSkillShowcase";
import { Button } from "@/shared/ui/button";
import { RpgEnvironment } from "@/shared/ui/rpg-environment";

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
  const [performingSkill, setPerformingSkill] = useState(false);
  const [skillBurstKey, setSkillBurstKey] = useState(0);
  const skillTimerRef = useRef<number | null>(null);

  const triggerSkillAnimation = useCallback(() => {
    if (skillTimerRef.current !== null) {
      window.clearTimeout(skillTimerRef.current);
    }
    setSkillBurstKey((prev) => prev + 1);
    setPerformingSkill(true);
    skillTimerRef.current = window.setTimeout(() => {
      skillTimerRef.current = null;
      setPerformingSkill(false);
    }, 920);
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      /jsdom/i.test(navigator.userAgent) ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      return;
    }

    const introTimer = window.setTimeout(triggerSkillAnimation, 220);
    const loopTimer = window.setInterval(triggerSkillAnimation, 4200);

    return () => {
      window.clearTimeout(introTimer);
      window.clearInterval(loopTimer);
      if (skillTimerRef.current !== null) {
        window.clearTimeout(skillTimerRef.current);
      }
    };
  }, [highlighted?.slug, triggerSkillAnimation]);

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
        <div className="rpg-character-art">
          <HeroSkillShowcase
            character={highlighted}
            performing={performingSkill}
            burstKey={skillBurstKey}
            onTriggerSkill={triggerSkillAnimation}
          />
        </div>
        <div className="rpg-character-info">
          <p className="rpg-kicker">Your playable adventurer</p>
          <h2>{highlighted.name}</h2>
          <p>{highlighted.theme}</p>
          <p>{highlighted.description}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="rpg-character-style !mt-0">{highlighted.attackStyle.label}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={triggerSkillAnimation}
              className="gap-1.5 border-[#e3d09b]/40 bg-[#0c1b23]/80 text-xs text-[#e3d09b] hover:bg-[#162d3a] hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Preview Skill
            </Button>
          </div>
        </div>
        <button type="button" aria-label="Next character" disabled={characters.length < 2} onClick={()=>setHighlighted(characters[(characters.findIndex(c=>c.slug===highlighted.slug)+1)%characters.length]!)}>→</button>
      </div> : <p>No playable characters are available yet.</p>}
      <div className="rpg-character-roster grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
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
