import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildBossBattlePresentationConfig,
  evaluateBattleVisualOutcome,
} from "@/game/adapters/AssessmentBattleAdapter";
import { PhaserBossArena } from "@/game/components/PhaserBossArena";
import { ALL_DEFAULT_BOSSES } from "@/modules/bosses/registry";
import { ALL_PLAYABLE_CHARACTERS } from "@/modules/characters/registry";
import { BossFightQuizRunner } from "../components/BossFightQuizRunner";
import type { StudentAssessmentSessionView } from "../types";

vi.mock("../actions", () => ({
  startAssessmentSessionAction: vi.fn(),
  submitBossQuestionAnswerAction: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

function buildMockSession(
  characterSlug: string,
  characterName: string,
  bossSlug: string,
  bossName: string
): StudentAssessmentSessionView {
  return {
    sessionId: `session-${characterSlug}-${bossSlug}`,
    assessmentId: "assessment-1",
    assessmentTitle: `Trial vs ${bossName}`,
    assessmentType: "formative",
    instructions: "Answer carefully.",
    questId: null,
    assessmentVersion: 1,
    attemptNumber: 1,
    maxAttempts: 3,
    passingScore: 70,
    showExplanations: true,
    status: "in_progress",
    currentQuestionIndex: 0,
    totalQuestions: 2,
    questions: [
      {
        id: "q-1",
        prompt: "What is 3 + 5?",
        questionType: "multiple_choice",
        options: ["7", "8", "9", "10"],
        points: 1,
        orderIndex: 1,
      },
      {
        id: "q-2",
        prompt: "Water freezes at 0°C.",
        questionType: "true_false",
        options: ["True", "False"],
        points: 1,
        orderIndex: 2,
      },
    ],
    answeredOutcomes: [],
    bossBattle: {
      bossName,
      bossHp: 100,
      bossMaxHp: 100,
      studentHp: 100,
      studentMaxHp: 100,
      characterSlug,
      characterName,
      bossSlug,
    },
    resumed: false,
  };
}

describe("5 Characters x 3 Bosses = 15 Boss Battle Combination Matrix", () => {
  it("builds and renders all 15 character-versus-boss combinations accurately with fallback stage", () => {
    let comboCount = 0;

    for (const character of ALL_PLAYABLE_CHARACTERS) {
      for (const boss of ALL_DEFAULT_BOSSES) {
        comboCount += 1;

        const config = buildBossBattlePresentationConfig({
          characterSlug: character.slug,
          bossSlug: boss.slug,
          bossName: boss.name,
          bossMaxHp: boss.defaultVisualHealth,
          studentMaxHp: 100,
          passingScore: 70,
        });

        expect(config.character.slug).toBe(character.slug);
        expect(config.boss.slug).toBe(boss.slug);
        expect(config.character.portraitPath).toBe(character.portraitPath);
        expect(config.boss.portraitPath).toBe(boss.portraitPath);

        const session = buildMockSession(
          character.slug,
          character.name,
          boss.slug,
          boss.name
        );

        const { unmount } = render(
          <BossFightQuizRunner assessmentId="assessment-1" initialSession={session} />
        );

        const arena = screen.getByTestId("boss-battle-arena");
        expect(arena.getAttribute("data-character-slug")).toBe(character.slug);
        expect(arena.getAttribute("data-boss-slug")).toBe(boss.slug);
        expect(
          screen.getByAltText(`${character.name} portrait`).getAttribute("src")
        ).toBe(character.portraitPath);
        expect(
          screen.getByAltText(`${boss.name} portrait`).getAttribute("src")
        ).toBe(boss.portraitPath);

        unmount();
      }
    }

    expect(comboCount).toBe(15);
  });

  it("supports reduced-motion toggling cleanly in the Boss Arena", () => {
    const config = buildBossBattlePresentationConfig({
      characterSlug: "mage",
      bossSlug: "grammar-wyrm",
      bossName: "Grammar Wyrm",
    });

    render(
      <PhaserBossArena
        config={config}
        bossHp={75}
        studentHp={100}
        latestEvent={{ seq: 1, type: "correct", label: "-25 HP" }}
      />
    );

    const toggle = screen.getByRole("button", { name: /Motion:/i });
    expect(toggle.textContent).toBe("Motion: Full");
    fireEvent.click(toggle);
    expect(toggle.textContent).toBe("Motion: Reduced");
  });

  it("never lets visual HP override academic passing score criteria", () => {
    const passedDespiteRemainingHp = evaluateBattleVisualOutcome({
      bossHp: 25,
      bossMaxHp: 100,
      studentHp: 40,
      studentMaxHp: 100,
      scorePercent: 75,
      passingScore: 70,
    });
    expect(passedDespiteRemainingHp.academicPassed).toBe(true);

    const failedDespiteZeroBossHp = evaluateBattleVisualOutcome({
      bossHp: 0,
      bossMaxHp: 100,
      studentHp: 80,
      studentMaxHp: 100,
      scorePercent: 50,
      passingScore: 70,
    });
    expect(failedDespiteZeroBossHp.academicPassed).toBe(false);
  });
});
