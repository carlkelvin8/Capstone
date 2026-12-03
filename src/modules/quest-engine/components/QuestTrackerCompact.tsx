"use client";

import { CheckCircle2, Circle, Lock } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import type { StudentQuestRuntime } from "../types";

interface QuestTrackerCompactProps {
  quests: StudentQuestRuntime[];
}

const STATE_LABELS: Record<StudentQuestRuntime["state"], string> = {
  locked: "Locked",
  available: "Available",
  in_progress: "In Progress",
  completed: "Completed",
};

export function selectActiveTrackedQuest(
  quests: StudentQuestRuntime[]
): StudentQuestRuntime | null {
  if (quests.length === 0) return null;
  return (
    quests.find((q) => q.state === "in_progress") ??
    quests.find((q) => q.state === "available") ??
    quests.find((q) => q.state === "locked") ??
    quests[quests.length - 1] ??
    null
  );
}

export function QuestTrackerCompact({ quests }: QuestTrackerCompactProps) {
  const tracked = selectActiveTrackedQuest(quests);

  if (!tracked) {
    return null;
  }

  return (
    <section
      aria-label="Active quest tracker"
      className="rpg-objectives rounded-lg border bg-card px-4 py-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge
            variant={
              tracked.state === "completed"
                ? "default"
                : tracked.state === "in_progress"
                  ? "secondary"
                  : "outline"
            }
          >
            {STATE_LABELS[tracked.state]}
          </Badge>
          <span className="text-sm font-semibold text-foreground">
            {tracked.title}
          </span>
        </div>
        <span className="font-medium text-muted-foreground">
          Reward: {tracked.xpReward} XP
        </span>
      </div>

      {tracked.state === "locked" ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Complete{" "}
            <strong className="text-foreground">
              {tracked.prerequisiteQuestTitle ?? "prerequisite quest"}
            </strong>{" "}
            to unlock.
          </span>
        </p>
      ) : (
        <ul className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
          {tracked.trackerSteps.map((step) => (
            <li key={step.key} className="flex items-center gap-1.5">
              {step.done ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span className={step.done ? "line-through opacity-75" : ""}>
                {step.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
