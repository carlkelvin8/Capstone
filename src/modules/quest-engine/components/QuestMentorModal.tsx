"use client";

import { Fragment, useEffect, useState, useTransition } from "react";
import { questSfx } from "@/game/audio/sound-effects";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { ErrorState } from "@/shared/ui/error-state";
import { BossFightQuizRunner } from "@/modules/assessments/components/BossFightQuizRunner";
import { MiniGameRunner } from "@/modules/mini-games/components/MiniGameRunner";
import {
  completeQuestLessonAction,
  interactWithMentorAction,
} from "../actions";
import { resolveNextMentorStage, type MentorOverlayStage } from "../state-machine";
import type {
  QuestCompletionOutcome,
  StudentQuestRuntime,
} from "../types";

interface QuestMentorModalProps {
  open: boolean;
  worldId: string;
  npcName: string;
  quest: StudentQuestRuntime | null;
  onQuestUpdated: (outcome?: QuestCompletionOutcome | null) => void;
  onClose: () => void;
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function LessonMarkdownBody({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const blocks: Array<{ type: "h1" | "h2" | "h3" | "ul" | "ol" | "p"; items: string[] }> = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("### ")) {
      blocks.push({ type: "h3", items: [line.slice(4)] });
    } else if (line.startsWith("## ")) {
      blocks.push({ type: "h2", items: [line.slice(3)] });
    } else if (line.startsWith("# ")) {
      blocks.push({ type: "h1", items: [line.slice(2)] });
    } else if (/^[-*]\s+/.test(line)) {
      const prev = blocks[blocks.length - 1];
      const text = line.replace(/^[-*]\s+/, "");
      if (prev?.type === "ul") prev.items.push(text);
      else blocks.push({ type: "ul", items: [text] });
    } else if (/^\d+\.\s+/.test(line)) {
      const prev = blocks[blocks.length - 1];
      const text = line.replace(/^\d+\.\s+/, "");
      if (prev?.type === "ol") prev.items.push(text);
      else blocks.push({ type: "ol", items: [text] });
    } else {
      blocks.push({ type: "p", items: [line] });
    }
  }

  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === "h1") {
          return (
            <h4 key={idx} className="text-base font-bold">
              {renderInlineMarkdown(block.items[0] ?? "")}
            </h4>
          );
        }
        if (block.type === "h2") {
          return (
            <h5 key={idx} className="text-sm font-bold">
              {renderInlineMarkdown(block.items[0] ?? "")}
            </h5>
          );
        }
        if (block.type === "h3") {
          return (
            <h6 key={idx} className="text-sm font-semibold">
              {renderInlineMarkdown(block.items[0] ?? "")}
            </h6>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={idx} className="list-decimal space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineMarkdown(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(block.items[0] ?? "")}</p>;
      })}
    </div>
  );
}

export function QuestMentorModal({
  open,
  worldId,
  npcName,
  quest,
  onQuestUpdated,
  onClose,
}: QuestMentorModalProps) {
  const [isPending, startTransition] = useTransition();
  const [stage, setStage] = useState<MentorOverlayStage>("dialogue");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completionOutcome, setCompletionOutcome] =
    useState<QuestCompletionOutcome | null>(null);
  const [locallyCompletedLessonIds, setLocallyCompletedLessonIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !quest) return;
    setErrorMessage(null);
    setCompletionOutcome(null);
    setLocallyCompletedLessonIds([]);

    if (quest.state === "locked") {
      setStage("locked");
      return;
    }

    if (quest.state === "completed") {
      setStage("completed");
      return;
    }

    setStage("dialogue");

    // Automatically record mentor interaction when opening an available quest
    if (!quest.mentorInteracted) {
      startTransition(async () => {
        const res = await interactWithMentorAction(quest.id, worldId);
        if (!res.ok) {
          setErrorMessage(
            res.error?.message ?? "Unable to start quest interaction."
          );
          return;
        }
        if (res.data?.questCompletion?.completed) {
          setCompletionOutcome(res.data.questCompletion);
          setStage("completed");
        }
        onQuestUpdated(res.data?.questCompletion ?? null);
      });
    }
  }, [open, quest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const effectiveLessons =
    quest?.lessons.map((l) =>
      locallyCompletedLessonIds.includes(l.id) ? { ...l, completed: true } : l
    ) ?? [];

  const activeLesson =
    effectiveLessons.find((l) => !l.completed) ?? effectiveLessons[0] ?? null;

  function handleContinueFromDialogue() {
    if (!quest) {
      onClose();
      return;
    }
    questSfx.questChime();
    const next = resolveNextMentorStage({
      ...quest,
      state: quest.state === "available" ? "in_progress" : quest.state,
      mentorInteracted: true,
      lessons: effectiveLessons,
    });
    setStage(next);
  }

  function handleCompleteLesson() {
    if (!quest || !activeLesson) return;
    setErrorMessage(null);

    startTransition(async () => {
      const res = await completeQuestLessonAction(
        quest.id,
        activeLesson.id,
        worldId
      );
      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to record lesson.");
        return;
      }

      setLocallyCompletedLessonIds((prev) =>
        prev.includes(activeLesson.id) ? prev : [...prev, activeLesson.id]
      );

      const updatedLessons = effectiveLessons.map((l) =>
        l.id === activeLesson.id ? { ...l, completed: true } : l
      );

      if (res.data.questCompletion?.completed) {
        questSfx.heal();
        setCompletionOutcome(res.data.questCompletion);
        setStage("completed");
      } else {
        questSfx.questChime();
        const nextStage = resolveNextMentorStage({
          ...quest,
          state: "in_progress",
          mentorInteracted: true,
          lessons: updatedLessons,
        });
        setStage(nextStage);
      }

      onQuestUpdated(res.data.questCompletion);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent
        className={`quest-mentor-dialog max-w-lg ${
          stage === "assessment" ? "quest-mentor-dialog--battle" : ""
        }`}
      >
        <DialogHeader className="quest-mentor-dialog__header">
          <DialogTitle className="quest-mentor-dialog__title">
            {quest?.npcName ?? npcName}
          </DialogTitle>
          <DialogDescription className="quest-mentor-dialog__description">
            {quest ? quest.title : "World Guide"}
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <ErrorState title="Quest notice" message={errorMessage} />
        ) : null}

        {!quest ? (
          <div className="space-y-4 text-sm">
            <p className="rounded-md border bg-muted/30 p-3 italic">
              &ldquo;Explore the platforms to discover published quests!&rdquo;
            </p>
            <div className="flex justify-end">
              <Button size="sm" onClick={onClose}>
                Continue Exploring
              </Button>
            </div>
          </div>
        ) : null}

        {quest && stage === "locked" ? (
          <div className="space-y-4 text-sm">
            <p className="rounded-md border bg-muted/30 p-3">
              This quest is currently locked. Check its class unlock date or complete{" "}
              <strong>{quest.prerequisiteQuestTitle ?? "the prior quest"}</strong>{" "}
              first to unlock these instructions.
            </p>
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={onClose}>
                Return to World
              </Button>
            </div>
          </div>
        ) : null}

        {quest && stage === "dialogue" ? (
          <div className="space-y-4 text-sm">
            <p className="rounded-md border bg-muted/30 p-3 italic">
              &ldquo;{quest.npcDialogue}&rdquo;
            </p>
            {quest.instructions ? (
              <p className="text-muted-foreground">{quest.instructions}</p>
            ) : null}
            {quest.learningObjectives.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Learning Objectives
                </p>
                <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs">
                  {quest.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex items-center justify-between pt-2">
              <Badge variant="secondary">{quest.xpReward} XP Reward</Badge>
              <Button
                size="sm"
                disabled={isPending}
                onClick={handleContinueFromDialogue}
              >
                {isPending ? "Starting..." : "Continue"}
              </Button>
            </div>
          </div>
        ) : null}

        {quest && stage === "lesson" && activeLesson ? (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{activeLesson.title}</h3>
              <span className="text-xs text-muted-foreground">
                {activeLesson.estimatedMinutes} min
              </span>
            </div>
            {activeLesson.instructions ? (
              <p className="rounded bg-secondary/50 p-2 text-xs text-secondary-foreground">
                {activeLesson.instructions}
              </p>
            ) : null}
            <div className="max-h-60 overflow-y-auto rounded border p-3">
              <LessonMarkdownBody markdown={activeLesson.bodyMarkdown} />
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={isPending}
                onClick={handleCompleteLesson}
              >
                {isPending ? "Saving progress..." : "Complete Lesson & Continue"}
              </Button>
            </div>
          </div>
        ) : null}

        {quest && stage === "challenge" && quest.miniGame ? (
          <MiniGameRunner
            miniGameId={quest.miniGame.id}
            title={quest.miniGame.title}
            instructions={quest.miniGame.instructions}
            passingScore={quest.miniGame.passingScore}
            payload={quest.miniGame.payload}
            questId={quest.id}
            worldId={worldId}
            onPassed={({ questCompletion }) => {
              if (questCompletion?.completed) {
                setCompletionOutcome(questCompletion);
              }
              onQuestUpdated(questCompletion);
            }}
            continueLabel={
              quest.assessment && !quest.assessment.passed
                ? "Continue to Assessment"
                : "Complete Challenge"
            }
            onContinueAfterPass={() => {
              if (completionOutcome?.completed) {
                setStage("completed");
              } else if (quest.assessment && !quest.assessment.passed) {
                setStage("assessment");
              } else {
                setStage("completed");
              }
            }}
          />
        ) : null}

        {quest && stage === "assessment" && quest.assessment ? (
          <BossFightQuizRunner
            assessmentId={quest.assessment.id}
            questId={quest.id}
            worldId={worldId}
            onPassed={({ questCompletion }) => {
              if (questCompletion?.completed) {
                setCompletionOutcome(questCompletion);
              }
              onQuestUpdated(questCompletion);
            }}
            continueLabel="Finish Quest"
            onContinueAfterPass={() => setStage("completed")}
          />
        ) : null}

        {quest && stage === "completed" ? (
          <div className="space-y-4 text-sm">
            <p className="rounded-md border bg-secondary/40 p-3 italic">
              &ldquo;{quest.npcCompletionDialogue}&rdquo;
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>Quest Completed</Badge>
              {completionOutcome && completionOutcome.xpAwarded > 0 ? (
                <Badge variant="secondary">
                  +{completionOutcome.xpAwarded} XP Earned
                </Badge>
              ) : null}
              {completionOutcome &&
              completionOutcome.unlockedQuestIds.length > 0 ? (
                <Badge variant="outline">Next Quest Unlocked</Badge>
              ) : null}
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={onClose}>
                Continue Adventure
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
