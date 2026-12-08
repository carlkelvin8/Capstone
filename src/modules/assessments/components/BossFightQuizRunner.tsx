"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ActionFeedback } from "@/shared/ui/action-feedback";
import { ErrorState } from "@/shared/ui/error-state";
import { SfxToggleButton } from "@/game/audio/SfxToggleButton";
import { buildBossBattlePresentationConfig } from "@/game/adapters/AssessmentBattleAdapter";
import {
  PhaserBossArena,
  type BossBattleFeedbackEvent,
} from "@/game/components/PhaserBossArena";
import type { QuestCompletionOutcome } from "@/modules/quest-engine/types";
import {
  startAssessmentSessionAction,
  submitBossQuestionAnswerAction,
} from "../actions";
import { ASSESSMENTS_ROUTES } from "../routes";
import type {
  AssessmentSubmissionSummary,
  BossBattleState,
  QuestionAnswerOutcome,
  StudentAssessmentSessionView,
} from "../types";

interface BossFightQuizRunnerProps {
  assessmentId: string;
  initialSession?: StudentAssessmentSessionView | null;
  questId?: string | null;
  worldId?: string | null;
  onPassed?: (params: {
    summary: AssessmentSubmissionSummary;
    questCompletion: QuestCompletionOutcome | null;
  }) => void;
  continueLabel?: string;
  onContinueAfterPass?: () => void;
}

export function BossFightQuizRunner({
  assessmentId,
  initialSession = null,
  questId = null,
  worldId = null,
  onPassed,
  continueLabel = "Continue",
  onContinueAfterPass,
}: BossFightQuizRunnerProps) {
  const [isPending, startTransition] = useTransition();
  const [session, setSession] = useState<StudentAssessmentSessionView | null>(
    initialSession
  );
  const [bossBattle, setBossBattle] = useState<BossBattleState | null>(
    initialSession?.bossBattle ?? null
  );
  const [questionIndex, setQuestionIndex] = useState(
    initialSession?.currentQuestionIndex ?? 0
  );
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [stepOutcome, setStepOutcome] = useState<QuestionAnswerOutcome | null>(
    null
  );
  const [pendingFinalSummary, setPendingFinalSummary] =
    useState<AssessmentSubmissionSummary | null>(null);
  const [finalSummary, setFinalSummary] =
    useState<AssessmentSubmissionSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState("Preparing your assessment…");
  const [latestEvent, setLatestEvent] =
    useState<BossBattleFeedbackEvent | null>(null);

  useEffect(() => {
    if (initialSession) return;
    let cancelled = false;
    setErrorMessage(null);
    setPendingMessage("Preparing your assessment…");

    startTransition(async () => {
      try {
        const res = await startAssessmentSessionAction({ assessmentId, questId });
        if (cancelled) return;
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not open this assessment."} Check your connection and try again.`);
          return;
        }
        setSession(res.data);
        setBossBattle(res.data.bossBattle);
        setQuestionIndex(res.data.currentQuestionIndex);
      } catch {
        if (cancelled) return;
        setErrorMessage("Could not open this assessment because the connection was interrupted. Check your connection and try again.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [assessmentId, questId, initialSession]);

  function handleRetryAssessment(forceNewAttempt = true) {
    if (isPending) return;
    setErrorMessage(null);
    setPendingMessage("Starting a new attempt…");

    startTransition(async () => {
      try {
        const res = await startAssessmentSessionAction({ assessmentId, questId, forceNewAttempt });
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not start another attempt."} Review the message and try again.`);
          return;
        }
        setStepOutcome(null);
        setPendingFinalSummary(null);
        setFinalSummary(null);
        setSelectedOption(null);
        setLatestEvent(null);
        setSession(res.data);
        setBossBattle(res.data.bossBattle);
        setQuestionIndex(res.data.currentQuestionIndex);
      } catch {
        setErrorMessage("Could not start another attempt because the connection was interrupted. Check your connection and try again.");
      }
    });
  }

  function handleSubmitAnswer() {
    if (!session || isPending || stepOutcome || finalSummary) return;
    const activeQuestion = session.questions[questionIndex];
    if (!activeQuestion) return;

    if (selectedOption === null) {
      setErrorMessage("Select an answer option before submitting.");
      return;
    }

    setErrorMessage(null);
    setPendingMessage("Checking your answer…");
    startTransition(async () => {
      try {
        const res = await submitBossQuestionAnswerAction({
          sessionId: session.sessionId,
          questionId: activeQuestion.id,
          selectedIndex: selectedOption,
          questId,
          worldId,
        });

        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not submit your answer."} Your selection is still here. Try again.`);
          return;
        }

      setBossBattle(res.data.bossBattle);
      setStepOutcome(res.data.outcome);
      setSelectedOption(null);

      setLatestEvent((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        type: res.data!.outcome.correct ? "correct" : "incorrect",
        label: res.data!.outcome.correct
          ? `-${res.data!.outcome.damageToBoss} HP`
          : `Shield -${res.data!.outcome.damageToStudent}`,
      }));

      if (res.data.isSessionComplete && res.data.finalSummary) {
        setPendingFinalSummary(res.data.finalSummary);
        if (res.data.finalSummary.passed) {
          onPassed?.({
            summary: res.data.finalSummary,
            questCompletion: res.data.questCompletion,
          });
        }
      }
      } catch {
        setErrorMessage("Could not submit your answer because the connection was interrupted. Your selection is still here; check your connection and try again.");
      }
    });
  }

  function handleAdvanceAfterOutcome() {
    setStepOutcome(null);
    if (pendingFinalSummary) {
      setLatestEvent((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        type: "complete",
        passed: pendingFinalSummary.passed,
      }));
      setFinalSummary(pendingFinalSummary);
      setPendingFinalSummary(null);
      return;
    }
    setQuestionIndex((idx) => idx + 1);
  }

  if (errorMessage && !session) {
    return <ErrorState title="Assessment unavailable" message={errorMessage} onRetry={() => handleRetryAssessment(false)} />;
  }

  if (!session || !bossBattle) {
    return (
      <ActionFeedback state="pending" message={pendingMessage} />
    );
  }

  const arenaConfig = buildBossBattlePresentationConfig({
    characterSlug: bossBattle.characterSlug,
    bossSlug: bossBattle.bossSlug,
    bossName: bossBattle.bossName,
    bossMaxHp: bossBattle.bossMaxHp,
    studentMaxHp: bossBattle.studentMaxHp,
    passingScore: session.passingScore,
  });

  const activeQuestion = finalSummary ? null : session.questions[questionIndex];
  if (!finalSummary && !activeQuestion) {
    return (
      <ErrorState
        title="Session state error"
        message="No remaining questions were found in this attempt."
      />
    );
  }

  const resultsContent = finalSummary ? (
    <>
      <div className="quest-battle-results__summary rounded-lg border p-4 space-y-2">
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {finalSummary.passed
            ? `Assessment complete. You passed with ${finalSummary.scorePercent} percent.`
            : `Assessment complete. You scored ${finalSummary.scorePercent} percent. Review your answers and retry if an attempt is available.`}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">
            {finalSummary.assessmentTitle}
          </h3>
          <Badge
            className="quest-battle-results__badge"
            variant={finalSummary.passed ? "default" : "destructive"}
          >
            {finalSummary.passed ? "Passed" : "Needs Review"}
          </Badge>
        </div>
        <p className="quest-battle-results__score font-medium">
          Academic Score: {finalSummary.scorePercent}% (
          {finalSummary.pointsEarned}/{finalSummary.totalPoints} pts) ·
          Required: {finalSummary.passingScore}%
        </p>
        <p className="quest-battle-results__meta text-xs text-muted-foreground">
          Attempt {finalSummary.attemptNumber} of {finalSummary.maxAttempts} ·{" "}
          Boss HP {finalSummary.bossBattle.bossHp}/
          {finalSummary.bossBattle.bossMaxHp} · Your HP{" "}
          {finalSummary.bossBattle.studentHp}/
          {finalSummary.bossBattle.studentMaxHp}
          </p>
          {finalSummary.xpAwarded > 0 ? (
            <Badge className="quest-battle-results__xp" variant="secondary">
              +{finalSummary.xpAwarded} XP Earned
            </Badge>
          ) : null}
        </div>

        <div className="quest-battle-results__list max-h-56 space-y-2 overflow-y-auto pr-1">
          {finalSummary.outcomes.map((item, idx) => (
            <div
              key={item.questionId}
              className={`quest-battle-results__item rounded border p-3 space-y-1 ${
                item.correct ? "is-correct" : "is-incorrect"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">
                  {idx + 1}. {item.prompt}
                </p>
                <Badge
                  className="quest-battle-results__badge"
                  variant={item.correct ? "default" : "outline"}
                >
                  {item.correct ? "Correct" : "Incorrect"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Your answer: {item.selectedText}
              </p>
              {finalSummary.showExplanations && item.explanation ? (
                <p className="text-xs text-muted-foreground">
                  {item.explanation}
                </p>
              ) : null}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            className="quest-battle-results__record"
            asChild
            size="sm"
            variant="outline"
          >
            <Link
              href={ASSESSMENTS_ROUTES.studentResult(finalSummary.submissionId)}
            >
              View Result Record
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            {finalSummary.passed && onContinueAfterPass ? (
              <Button
                className="quest-battle-runner__attack"
                size="sm"
                onClick={onContinueAfterPass}
              >
                {continueLabel}
              </Button>
            ) : null}
            {!finalSummary.passed && finalSummary.canRetry ? (
              <Button
                className="quest-battle-runner__attack"
                size="sm"
                disabled={isPending}
                onClick={() => handleRetryAssessment()}
              >
                {isPending ? "Starting retry…" : "Retry Assessment"}
              </Button>
            ) : null}
          </div>
        </div>
      </>
  ) : null;

  return (
    <div
      className={
        finalSummary
          ? `quest-battle-results space-y-4 text-sm ${
              finalSummary.passed ? "is-victory" : "is-defeat"
            }`
          : "quest-battle-runner space-y-4 text-sm"
      }
    >
      {!finalSummary && activeQuestion ? (
        <>
          <div className="quest-battle-runner__topline flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="quest-battle-runner__title text-base font-semibold">
                {session.assessmentTitle}
              </h3>
              <p className="quest-battle-runner__meta text-xs text-muted-foreground">
                Round {Math.min(questionIndex + 1, session.totalQuestions)} of{" "}
                {session.totalQuestions} <span aria-hidden="true">/</span> Attempt{" "}
                {session.attemptNumber} of {session.maxAttempts}{" "}
                <span aria-hidden="true">/</span> Mastery{" "}
                {session.passingScore}%
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SfxToggleButton />
              <Badge
                variant="outline"
                className="quest-battle-runner__type capitalize"
              >
                {activeQuestion.questionType === "true_false"
                  ? "True or False"
                  : "Multiple Choice"}
              </Badge>
            </div>
          </div>

          {session.resumed && questionIndex > 0 && !stepOutcome ? (
            <p
              role="status"
              className="quest-battle-runner__notice rounded border bg-secondary/50 px-3 py-2 text-xs"
            >
              Resumed saved session at Question {questionIndex + 1}.
            </p>
          ) : null}
        </>
      ) : null}

      {finalSummary && errorMessage ? (
        <ErrorState title="Retry could not start" message={errorMessage} />
      ) : null}
      {finalSummary && isPending ? (
        <ActionFeedback state="pending" message={pendingMessage} />
      ) : null}

      <PhaserBossArena
        config={arenaConfig}
        bossHp={bossBattle.bossHp}
        studentHp={bossBattle.studentHp}
        latestEvent={latestEvent}
      />

      {resultsContent}

      {!finalSummary && activeQuestion ? (
        <>

      {errorMessage ? (
        <div className="quest-battle-runner__error">
          <ErrorState title="Action notice" message={errorMessage} />
        </div>
      ) : null}
      {isPending ? <ActionFeedback state="pending" message={pendingMessage} /> : null}

      {stepOutcome ? (
        <div
          role="status"
          className={`quest-battle-runner__outcome space-y-3 rounded-lg border p-4 ${
            stepOutcome.correct ? "is-correct" : "is-incorrect"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="quest-battle-runner__outcome-title font-semibold">
              {stepOutcome.correct
                ? `Direct Hit! -${stepOutcome.damageToBoss} Boss HP`
                : `Shield Hit! -${stepOutcome.damageToStudent} Challenger HP`}
            </span>
            <Badge
              className="quest-battle-runner__type"
              variant={stepOutcome.correct ? "default" : "destructive"}
            >
              {stepOutcome.correct ? "Correct" : "Incorrect"}
            </Badge>
          </div>
          {session.showExplanations && stepOutcome.explanation ? (
            <p className="quest-battle-runner__explanation text-base leading-relaxed text-muted-foreground">
              {stepOutcome.explanation}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button
              autoFocus
              className="quest-battle-runner__advance min-h-11"
              size="sm"
              onClick={handleAdvanceAfterOutcome}
            >
              {pendingFinalSummary ? "See Results" : "Next Question"}
            </Button>
          </div>
        </div>
      ) : (
        <fieldset disabled={isPending} aria-busy={isPending} className="quest-battle-runner__question space-y-3 rounded-lg border p-4">
          <legend className="quest-battle-runner__prompt px-1 text-sm font-semibold">
            {activeQuestion.prompt}
          </legend>

          {session.instructions && questionIndex === 0 ? (
            <p className="quest-battle-runner__instructions text-xs text-muted-foreground">
              {session.instructions}
            </p>
          ) : null}

          <div className="quest-battle-runner__options grid gap-2 sm:grid-cols-2">
            {activeQuestion.options.map((optionText, idx) => (
              <label
                key={idx}
                className={`quest-battle-runner__option flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors ${
                  selectedOption === idx
                    ? "is-selected border-primary bg-primary/5 font-medium"
                    : "hover:bg-muted/40"
                }`}
              >
                <input
                  type="radio"
                  name={`question-${activeQuestion.id}`}
                  aria-label={optionText}
                  checked={selectedOption === idx}
                  onChange={() => setSelectedOption(idx)}
                  className="sr-only"
                />
                <span className="quest-battle-runner__option-key" aria-hidden="true">
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="quest-battle-runner__option-text">
                  {optionText}
                </span>
                <span
                  className="quest-battle-runner__option-indicator"
                  aria-hidden="true"
                />
              </label>
            ))}
          </div>

          <div className="quest-battle-runner__actions flex items-center justify-between gap-3 pt-1">
            <span className="quest-battle-runner__hint hidden sm:block">
              Choose your answer, then unleash your move.
            </span>
            <Button
              type="button"
              size="sm"
              className="quest-battle-runner__attack"
              disabled={isPending || selectedOption === null}
              onClick={handleSubmitAnswer}
            >
              {isPending ? "Checking answer…" : "Submit Answer"}
            </Button>
          </div>
        </fieldset>
      )}
        </>
      ) : null}
    </div>
  );
}
