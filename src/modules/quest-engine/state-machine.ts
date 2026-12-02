import type {
  QuestRuntimeState,
  QuestTrackerStepItem,
  StudentQuestRuntime,
} from "./types";

export interface QuestStateDerivationInput {
  prerequisiteQuestId: string | null;
  completedQuestIds: ReadonlySet<string>;
  persistedStatus: "not_started" | "in_progress" | "completed" | null;
  mentorInteracted: boolean;
}

export function deriveQuestState(
  input: QuestStateDerivationInput
): QuestRuntimeState {
  if (input.persistedStatus === "completed") {
    return "completed";
  }

  if (
    input.prerequisiteQuestId &&
    !input.completedQuestIds.has(input.prerequisiteQuestId)
  ) {
    return "locked";
  }

  if (input.persistedStatus === "in_progress" || input.mentorInteracted) {
    return "in_progress";
  }

  return "available";
}

export interface CompletionCheckInput {
  mentorInteracted: boolean;
  requiredLessonIds: string[];
  completedLessonIds: ReadonlySet<string>;
  miniGameId: string | null;
  miniGameCompleted: boolean;
  assessmentId: string | null;
  assessmentPassed: boolean;
}

export function evaluateQuestCompletionConditions(
  input: CompletionCheckInput
): { met: boolean; missingReason: string | null } {
  if (!input.mentorInteracted) {
    return {
      met: false,
      missingReason: "Interact with the virtual mentor to begin this quest.",
    };
  }

  for (const lessonId of input.requiredLessonIds) {
    if (!input.completedLessonIds.has(lessonId)) {
      return {
        met: false,
        missingReason: "Complete all required lessons before finishing this quest.",
      };
    }
  }

  if (input.miniGameId && !input.miniGameCompleted) {
    return {
      met: false,
      missingReason:
        "Complete the required learning challenge before finishing this quest.",
    };
  }

  if (input.assessmentId && !input.assessmentPassed) {
    return {
      met: false,
      missingReason:
        "Pass the required assessment before finishing this quest.",
    };
  }

  return { met: true, missingReason: null };
}

export function buildQuestTrackerSteps(params: {
  mentorInteracted: boolean;
  lessons: Array<{ id: string; title: string; completed: boolean }>;
  miniGame: { title: string; completed: boolean } | null;
  assessment: { title: string; passed: boolean } | null;
}): QuestTrackerStepItem[] {
  const steps: QuestTrackerStepItem[] = [
    {
      key: "mentor",
      label: "Speak with Mentor",
      done: params.mentorInteracted,
    },
  ];

  for (const lesson of params.lessons) {
    steps.push({
      key: `lesson-${lesson.id}`,
      label: `Lesson: ${lesson.title}`,
      done: lesson.completed,
    });
  }

  if (params.miniGame) {
    steps.push({
      key: "minigame",
      label: `Challenge: ${params.miniGame.title}`,
      done: params.miniGame.completed,
    });
  }

  if (params.assessment) {
    steps.push({
      key: "assessment",
      label: `Assessment: ${params.assessment.title}`,
      done: params.assessment.passed,
    });
  }

  return steps;
}

export type MentorOverlayStage =
  | "locked"
  | "dialogue"
  | "lesson"
  | "challenge"
  | "assessment"
  | "completed";

export function resolveNextMentorStage(
  quest: StudentQuestRuntime
): MentorOverlayStage {
  if (quest.state === "locked") return "locked";
  if (quest.state === "completed") return "completed";

  const hasIncompleteLesson = quest.lessons.some((l) => !l.completed);
  if (hasIncompleteLesson) return "lesson";

  if (quest.miniGame && !quest.miniGame.completed) return "challenge";

  if (quest.assessment && !quest.assessment.passed) return "assessment";

  return "completed";
}

// Per-key async mutex to serialize concurrent completion/progression operations in-process
const activeLocks = new Map<string, Promise<void>>();

export async function withPerKeyLock<T>(
  key: string,
  operation: () => Promise<T>
): Promise<T> {
  const previous = activeLocks.get(key) ?? Promise.resolve();
  let releaseLock!: () => void;
  const current = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  const chained = previous.then(() => current);
  activeLocks.set(key, chained);

  await previous;
  try {
    return await operation();
  } finally {
    releaseLock();
    if (activeLocks.get(key) === chained) {
      activeLocks.delete(key);
    }
  }
}
