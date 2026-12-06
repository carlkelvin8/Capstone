"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { announceSaved } from "@/shared/ui/save-confirmation";
import { useFormDirty } from "@/shared/ui/use-form-dirty";
import { Button } from "@/shared/ui/button";
import { ActionFeedback, UnsavedChangesNotice } from "@/shared/ui/action-feedback";
import { ErrorState } from "@/shared/ui/error-state";
import { useUnsavedChangesGuard } from "@/shared/ui/use-unsaved-changes-guard";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveQuestCmsAction } from "../actions";
import type { QuestCmsRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";

interface QuestCmsFormProps {
  initial?: QuestCmsRecord;
  units: Array<{ id: string; title: string }>;
  gameWorlds: Array<{ id: string; title: string }>;
  lessons: Array<{ id: string; title: string }>;
  quests: Array<{ id: string; title: string }>;
  miniGames: Array<{ id: string; title: string }>;
  assessments: Array<{ id: string; title: string }>;
}

export function QuestCmsForm({
  initial,
  units,
  gameWorlds,
  lessons,
  quests,
  miniGames,
  assessments,
}: QuestCmsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyForm = useFormDirty(setIsDirty);
  useUnsavedChangesGuard(isDirty || isPending, isPending ? "Your save is finishing. Leave this page?" : undefined);
  const selectedLessons = new Set(initial?.required_lesson_ids ?? []);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await saveQuestCmsAction(formData);
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not save the quest."} Your edits are still here. Review the form and try again.`);
          return;
        }
        setIsDirty(false);
        setSuccessMessage("Quest saved. Opening the quest…");
        announceSaved("Quest saved successfully.");
        router.push(LEARNING_CONTENT_ROUTES.questDetail(res.data.id));
        router.refresh();
      } catch {
        setErrorMessage("Could not save the quest because the connection was interrupted. Your edits are still here; check your connection and try again.");
      }
    });
  }

  return (
    <form {...dirtyForm} onSubmit={handleSubmit} className="content-editor-form max-w-xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}
      {successMessage ? <ActionFeedback state="success" message={successMessage} /> : null}
      {isDirty && !isPending ? <UnsavedChangesNotice /> : null}
      {isPending && !successMessage ? <ActionFeedback state="pending" message="Saving quest… Keep this page open." /> : null}

      <fieldset disabled={isPending || Boolean(successMessage)} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">Quest Title</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Bridge of Equivalent Fractions"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="learningModuleId">Learning Unit</Label>
          <select
            id="learningModuleId"
            name="learningModuleId"
            defaultValue={initial?.learning_module_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Select unit</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gameMapId">Game World</Label>
          <select
            id="gameMapId"
            name="gameMapId"
            defaultValue={initial?.game_map_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Select game world</option>
            {gameWorlds.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Quest Summary</Label>
        <textarea
          id="description"
          name="description"
          rows={2}
          required
          defaultValue={initial?.description ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="npcName">Virtual Mentor Name</Label>
          <Input
            id="npcName"
            name="npcName"
            defaultValue={initial?.npc_name ?? "World Mentor"}
            placeholder="Mentor Aria"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="npcIdentifier">World Mentor Location</Label>
          <select
            id="npcIdentifier"
            name="npcIdentifier"
            defaultValue={initial?.npc_identifier ?? "guide_npc"}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="guide_npc">Primary Guide (Entrance)</option>
            <option value="scholar_npc">Upper Platform Scholar</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="npcDialogue">Mentor Greeting &amp; Quest Dialogue</Label>
        <textarea
          id="npcDialogue"
          name="npcDialogue"
          rows={2}
          defaultValue={initial?.npc_dialogue ?? ""}
          placeholder="Welcome, explorer! Complete the fraction lessons to unlock the bridge."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="npcCompletionDialogue">
          Mentor Completion Feedback
        </Label>
        <textarea
          id="npcCompletionDialogue"
          name="npcCompletionDialogue"
          rows={2}
          defaultValue={initial?.npc_completion_dialogue ?? ""}
          placeholder="Great job mastering equivalent fractions! The next quest is now unlocked."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="learningObjectivesText">
          Learning Objectives (one per line)
        </Label>
        <textarea
          id="learningObjectivesText"
          name="learningObjectivesText"
          rows={2}
          defaultValue={(initial?.learning_objectives ?? []).join("\n")}
          placeholder="Identify equivalent fractions&#10;Apply common denominators"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="instructions">Student Instructions</Label>
        <textarea
          id="instructions"
          name="instructions"
          rows={2}
          defaultValue={initial?.instructions ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="prerequisiteQuestId">Prerequisite Quest</Label>
          <select
            id="prerequisiteQuestId"
            name="prerequisiteQuestId"
            defaultValue={initial?.prerequisite_quest_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">None</option>
            {quests
              .filter((q) => q.id !== initial?.id)
              .map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title}
                </option>
              ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="xpReward">XP Reward</Label>
          <Input
            id="xpReward"
            name="xpReward"
            type="number"
            min={0}
            max={5000}
            defaultValue={initial?.xp_reward ?? 100}
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Required Lessons</legend>
        <div className="grid grid-cols-1 gap-2 rounded-md border p-3 sm:grid-cols-2">
          {lessons.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No lessons authored yet.
            </p>
          ) : (
            lessons.map((lesson) => (
              <label
                key={lesson.id}
                className="flex items-center gap-2 text-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  name="requiredLessonIds"
                  value={lesson.id}
                  defaultChecked={selectedLessons.has(lesson.id)}
                  className="h-4 w-4 rounded border-input"
                />
                <span>{lesson.title}</span>
              </label>
            ))
          )}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="miniGameId">Learning Challenge (Mini-Game)</Label>
          <select
            id="miniGameId"
            name="miniGameId"
            defaultValue={initial?.mini_game_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">None</option>
            {miniGames.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="assessmentId">Assessment</Label>
          <select
            id="assessmentId"
            name="assessmentId"
            defaultValue={initial?.assessment_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">None</option>
            {assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="status">Publication State</Label>
        <select
          id="status"
          name="status"
          defaultValue={initial?.status ?? "draft"}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="content-editor-actions">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save Quest"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.quests}>Cancel</Link>
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
