import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BossFightQuizRunner } from "../components/BossFightQuizRunner";
import type { StudentAssessmentSessionView } from "../types";

const mockSubmitBossQuestionAnswerAction = vi.fn();
const mockStartAssessmentSessionAction = vi.fn();
afterEach(cleanup);

vi.mock("../actions", () => ({
  startAssessmentSessionAction: (...args: unknown[]) =>
    mockStartAssessmentSessionAction(...args),
  submitBossQuestionAnswerAction: (payload: unknown) =>
    mockSubmitBossQuestionAnswerAction(payload),
}));

const initialSession: StudentAssessmentSessionView = {
  sessionId: "00000000-0000-4000-8000-000000000201",
  assessmentId: "00000000-0000-4000-8000-000000000101",
  assessmentTitle: "Algebra Boss Quiz",
  assessmentType: "summative",
  instructions: "Pick the true statement.",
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
      id: "q1",
      prompt: "True or False: 3 + 5 = 8.",
      questionType: "true_false",
      options: ["True", "False"],
      points: 1,
      orderIndex: 1,
    },
    {
      id: "q2",
      prompt: "What is 6 x 2?",
      questionType: "multiple_choice",
      options: ["10", "12", "14"],
      points: 1,
      orderIndex: 2,
    },
  ],
  answeredOutcomes: [],
  bossBattle: {
    bossName: "Math Titan",
    bossHp: 100,
    bossMaxHp: 100,
    studentHp: 100,
    studentMaxHp: 100,
  },
  resumed: false,
};

describe("BossFightQuizRunner UI", () => {
  it("keeps the arena mounted with verified score and rewards after the final answer", async () => {
    const question = initialSession.questions[0]!;
    const battle = { ...initialSession.bossBattle, bossHp: 0 };
    const outcome = {
      questionId: question.id, prompt: question.prompt, questionType: question.questionType,
      selectedIndex: 0, selectedText: "True", correct: true, pointsEarned: 1,
      maxPoints: 1, damageToBoss: 100, damageToStudent: 0, explanation: "Correct reasoning.",
    };
    mockSubmitBossQuestionAnswerAction.mockResolvedValue({ ok: true, data: {
      outcome, bossBattle: battle, isSessionComplete: true, questCompletion: null,
      finalSummary: {
        submissionId: "result-1", assessmentTitle: "Algebra Boss Quiz", passed: true,
        scorePercent: 100, pointsEarned: 1, totalPoints: 1, passingScore: 70,
        attemptNumber: 1, maxAttempts: 3, bossBattle: battle, xpAwarded: 25,
        outcomes: [outcome], showExplanations: true,
      },
    }});
    render(<BossFightQuizRunner assessmentId={initialSession.assessmentId}
      initialSession={{...initialSession,totalQuestions:1,questions:[question]}}/>);
    expect(screen.getByRole("button",{name:"Unleash attack"})).toBeDisabled();
    fireEvent.click(screen.getByRole("radio",{name:"True"}));
    fireEvent.click(screen.getByRole("button",{name:"Unleash attack"}));
    await waitFor(()=>expect(screen.getByRole("button",{name:"See Results"})).toBeTruthy());
    fireEvent.click(screen.getByRole("button",{name:"See Results"}));
    expect(screen.getByTestId("boss-battle-arena")).toBeTruthy();
    expect(screen.getByText(/Academic Score: 100%/)).toBeTruthy();
    expect(screen.getByText(/25 XP Earned/)).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Unleash attack"})).toBeNull();
  });
  it("renders question progress, options, Unleash attack action, HP bars, and corrective feedback", async () => {
    mockSubmitBossQuestionAnswerAction.mockResolvedValue({
      ok: true,
      data: {
        sessionId: initialSession.sessionId,
        outcome: {
          questionId: "q1",
          prompt: "True or False: 3 + 5 = 8.",
          questionType: "true_false",
          selectedIndex: 0,
          selectedText: "True",
          correct: true,
          pointsEarned: 1,
          maxPoints: 1,
          damageToBoss: 50,
          damageToStudent: 0,
          explanation: "3 plus 5 equals 8.",
        },
        bossBattle: {
          bossName: "Math Titan",
          bossHp: 50,
          bossMaxHp: 100,
          studentHp: 100,
          studentMaxHp: 100,
        },
        currentQuestionIndex: 1,
        isSessionComplete: false,
        submissionId: null,
        finalSummary: null,
        questCompletion: null,
      },
    });

    render(
      <BossFightQuizRunner
        assessmentId={initialSession.assessmentId}
        initialSession={initialSession}
      />
    );

    expect(screen.getByText(/Round 1 of 2/i)).toBeTruthy();
    expect(screen.getByText("True or False: 3 + 5 = 8.")).toBeTruthy();
    expect(screen.getAllByText("100/100 HP")).toHaveLength(2);

    fireEvent.click(screen.getByLabelText("True"));
    fireEvent.click(screen.getByRole("button", { name: "Unleash attack" }));

    await waitFor(() => {
      expect(screen.getByText(/Direct Hit! -50 Boss HP/i)).toBeTruthy();
      expect(screen.getByText("3 plus 5 equals 8.")).toBeTruthy();
      expect(screen.getByText("50/100 HP")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Next Question" }));
    expect(screen.getByText("What is 6 x 2?")).toBeTruthy();
    expect(screen.getByText(/Round 2 of 2/i)).toBeTruthy();
  });
});
