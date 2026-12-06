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
import type { MiniGameType } from "@/shared/supabase/types";
import { saveMiniGameCmsAction } from "../actions";
import type { MiniGameCmsRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";

interface MiniGameCmsFormProps {
  initial?: MiniGameCmsRecord;
  lessons: Array<{ id: string; title: string }>;
  lessonId?: string;
}

export function MiniGameCmsForm({ initial, lessons, lessonId }: MiniGameCmsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyForm = useFormDirty(setIsDirty);
  useUnsavedChangesGuard(isDirty || isPending, isPending ? "Your save is finishing. Leave this page?" : undefined);
  const [gameType, setGameType] = useState<MiniGameType>(
    initial?.game_type === "quiz_battle"
      ? "multiple_choice"
      : initial?.game_type === "sequencing"
        ? "sorting"
        : initial?.game_type ?? "matching"
  );
  const [sortingMode, setSortingMode] = useState<"sequence" | "category">(
    initial?.config_json?.mode ??
      (initial?.game_type === "sequencing" ? "sequence" : "category")
  );

  const initialPairsOrItems = initial?.config_json?.pairs?.length
    ? initial.config_json.pairs.map((p) => ({
        prompt: p.leftLabel,
        answer: p.rightLabel,
      }))
    : initial?.config_json?.items?.length
      ? initial.config_json.items
      : [
          { prompt: "", answer: "" },
          { prompt: "", answer: "" },
        ];

  const [items, setItems] =
    useState<Array<{ prompt: string; answer: string }>>(initialPairsOrItems);
  const [mcCount, setMcCount] = useState(
    Math.max(1, initial?.config_json?.questions?.length ?? 1)
  );

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await saveMiniGameCmsAction(formData);
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not save the mini-game."} Your edits are still here. Review the form and try again.`);
          return;
        }
        setIsDirty(false);
        setSuccessMessage("Mini-game saved. Opening the mini-game…");
        announceSaved("Mini-game saved successfully.");
        router.push(LEARNING_CONTENT_ROUTES.miniGameDetail(res.data.id));
        router.refresh();
      } catch {
        setErrorMessage("Could not save the mini-game because the connection was interrupted. Your edits are still here; check your connection and try again.");
      }
    });
  }

  return (
    <form {...dirtyForm} onSubmit={handleSubmit} className="content-editor-form max-w-2xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}
      {successMessage ? <ActionFeedback state="success" message={successMessage} /> : null}
      {isDirty && !isPending ? <UnsavedChangesNotice /> : null}
      {isPending && !successMessage ? <ActionFeedback state="pending" message="Saving mini-game… Keep this page open." /> : null}

      <fieldset disabled={isPending || Boolean(successMessage)} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">Challenge Title</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Fraction Pair Match"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="gameType">Mini-Game Template</Label>
          <select
            id="gameType"
            name="gameType"
            value={gameType}
            onChange={(e) => setGameType(e.target.value as MiniGameType)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="multiple_choice">Multiple Choice Challenge</option>
            <option value="matching">Matching Challenge</option>
            <option value="sorting">Sorting Challenge</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lessonId">Associated Lesson</Label>
          <select
            id="lessonId"
            name="lessonId"
            defaultValue={initial?.lesson_id ?? lessonId ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Optional</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="passingScore">Passing Score (%)</Label>
          <Input
            id="passingScore"
            name="passingScore"
            type="number"
            min={0}
            max={100}
            defaultValue={initial?.passing_score ?? 70}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="xpReward">Standalone XP</Label>
          <Input
            id="xpReward"
            name="xpReward"
            type="number"
            min={0}
            max={5000}
            defaultValue={initial?.xp_reward ?? 25}
          />
        </div>
      </div>

      {gameType === "sorting" ? (
        <div className="space-y-1.5">
          <Label htmlFor="sortingMode">Sorting Arrangement Mode</Label>
          <select
            id="sortingMode"
            name="sortingMode"
            value={sortingMode}
            onChange={(e) =>
              setSortingMode(e.target.value as "sequence" | "category")
            }
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="category">Category Grouping</option>
            <option value="sequence">Ordered Sequence</option>
          </select>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="instructions">Student Instructions</Label>
        <textarea
          id="instructions"
          name="instructions"
          rows={2}
          defaultValue={initial?.instructions ?? ""}
          placeholder="Complete the challenge items accurately to master this concept."
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {gameType === "multiple_choice" ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Multiple Choice Questions</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsDirty(true);
                setMcCount((c) => c + 1);
              }}
            >
              Add question
            </Button>
          </div>

          {Array.from({ length: mcCount }).map((_, idx) => {
            const existing = initial?.config_json?.questions?.[idx];
            return (
              <div key={idx} className="space-y-2.5 rounded-lg border p-3.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  Question {idx + 1}
                </p>
                <Input
                  name="mcPrompt"
                  placeholder="Enter question prompt"
                  defaultValue={existing?.prompt ?? ""}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    name="mcOpt0"
                    placeholder="Option A"
                    defaultValue={existing?.options?.[0] ?? ""}
                  />
                  <Input
                    name="mcOpt1"
                    placeholder="Option B"
                    defaultValue={existing?.options?.[1] ?? ""}
                  />
                  <Input
                    name="mcOpt2"
                    placeholder="Option C (optional)"
                    defaultValue={existing?.options?.[2] ?? ""}
                  />
                  <Input
                    name="mcOpt3"
                    placeholder="Option D (optional)"
                    defaultValue={existing?.options?.[3] ?? ""}
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    name="mcCorrect"
                    defaultValue={String(existing?.correctIndex ?? 0)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                  >
                    <option value="0">Correct: Option A</option>
                    <option value="1">Correct: Option B</option>
                    <option value="2">Correct: Option C</option>
                    <option value="3">Correct: Option D</option>
                  </select>
                  <Input
                    name="mcFeedback"
                    placeholder="Educational feedback (optional)"
                    defaultValue={existing?.feedback ?? ""}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>
              {gameType === "matching"
                ? "Matching Pairs"
                : sortingMode === "sequence"
                  ? "Sequence Steps (in correct order from Step 1)"
                  : "Items & Target Categories"}
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsDirty(true);
                setItems([...items, { prompt: "", answer: "" }]);
              }}
            >
              Add item
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-2">
                <Input
                  name="itemPrompt"
                  aria-label={`Item ${idx + 1} prompt`}
                  placeholder={
                    gameType === "matching"
                      ? "Term / Concept"
                      : `Item ${idx + 1}`
                  }
                  defaultValue={item.prompt}
                />
                {gameType === "sorting" && sortingMode === "sequence" ? (
                  <Input
                    name="itemAnswer"
                    aria-label={`Item ${idx + 1} step`}
                    value={`Step ${idx + 1}`}
                    readOnly
                    className="bg-muted/40"
                  />
                ) : (
                  <Input
                    name="itemAnswer"
                    aria-label={`Item ${idx + 1} target`}
                    placeholder={
                      gameType === "matching"
                        ? "Matching Definition"
                        : "Target Category"
                    }
                    defaultValue={item.answer}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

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
          {isPending ? "Saving…" : "Save Mini-Game"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.miniGames}>Cancel</Link>
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
