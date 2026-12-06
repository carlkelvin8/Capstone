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
import { saveAssessmentCmsAction } from "../actions";
import type { BossCharacterRecord } from "@/modules/bosses/db";
import type { AssessmentCmsRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";

interface AssessmentCmsFormProps {
  initial?: AssessmentCmsRecord;
  availableBosses?: BossCharacterRecord[];
}

export function AssessmentCmsForm({
  initial,
  availableBosses = [],
}: AssessmentCmsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyForm = useFormDirty(setIsDirty);
  useUnsavedChangesGuard(isDirty || isPending, isPending ? "Your save is finishing. Leave this page?" : undefined);
  const [selectedBossId, setSelectedBossId] = useState(
    initial?.boss_character_id ?? ""
  );
  const [bossName, setBossName] = useState(
    initial?.boss_name ?? "Knowledge Guardian"
  );
  const [questionCount, setQuestionCount] = useState(
    Math.max(1, initial?.questions?.length ?? 1)
  );
  const [questionTypes, setQuestionTypes] = useState<
    Record<number, "multiple_choice" | "true_false">
  >(() => {
    const map: Record<number, "multiple_choice" | "true_false"> = {};
    (initial?.questions ?? []).forEach((q, idx) => {
      map[idx] =
        q.question_type === "true_false" ? "true_false" : "multiple_choice";
    });
    return map;
  });

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await saveAssessmentCmsAction(formData);
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not save the assessment."} Your edits are still here. Review the form and try again.`);
          return;
        }
        setIsDirty(false);
        setSuccessMessage("Assessment saved. Opening the assessment…");
        announceSaved("Assessment saved successfully.");
        router.push(LEARNING_CONTENT_ROUTES.assessmentDetail(res.data.id));
        router.refresh();
      } catch {
        setErrorMessage("Could not save the assessment because the connection was interrupted. Your edits are still here; check your connection and try again.");
      }
    });
  }

  return (
    <form {...dirtyForm} onSubmit={handleSubmit} className="content-editor-form max-w-2xl space-y-5">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}
      {successMessage ? <ActionFeedback state="success" message={successMessage} /> : null}
      {isDirty && !isPending ? <UnsavedChangesNotice /> : null}
      {isPending && !successMessage ? <ActionFeedback state="pending" message="Saving assessment… Keep this page open." /> : null}

      <fieldset disabled={isPending || Boolean(successMessage)} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="title">Assessment Title</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Fractions Checkpoint Quiz"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="assessmentType">Assessment Type</Label>
          <select
            id="assessmentType"
            name="assessmentType"
            defaultValue={initial?.assessment_type ?? "formative"}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="diagnostic">Diagnostic</option>
            <option value="formative">Formative</option>
            <option value="summative">Summative</option>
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
          <Label htmlFor="maxAttempts">Max Attempts</Label>
          <Input
            id="maxAttempts"
            name="maxAttempts"
            type="number"
            min={1}
            max={20}
            defaultValue={initial?.max_attempts ?? 3}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="bossCharacterId">Assigned Boss Character</Label>
          <select
            id="bossCharacterId"
            name="bossCharacterId"
            value={selectedBossId}
            onChange={(e) => {
              const nextId = e.target.value;
              setSelectedBossId(nextId);
              const matched = availableBosses.find((b) => b.id === nextId);
              if (matched) {
                setBossName(matched.name);
              }
            }}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Default (Knowledge Golem)</option>
            {availableBosses.map((boss) => (
              <option key={boss.id} value={boss.id}>
                {boss.name}
                {boss.subject?.name ? ` (${boss.subject.name})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bossName">Boss Display Name</Label>
          <Input
            id="bossName"
            name="bossName"
            value={bossName}
            onChange={(e) => setBossName(e.target.value)}
            placeholder="Knowledge Golem"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="xpReward">Standalone XP Reward</Label>
          <Input
            id="xpReward"
            name="xpReward"
            type="number"
            min={0}
            max={5000}
            defaultValue={initial?.xp_reward ?? 50}
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="showExplanations"
          defaultChecked={initial?.show_explanations ?? true}
        />
        <span>Show question explanations after submission</span>
      </label>

      <div className="space-y-1.5">
        <Label htmlFor="instructions">Assessment Rules &amp; Instructions</Label>
        <textarea
          id="instructions"
          name="instructions"
          rows={2}
          defaultValue={initial?.instructions ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Questions</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setIsDirty(true);
              setQuestionCount((c) => c + 1);
            }}
          >
            Add question
          </Button>
        </div>

        {Array.from({ length: questionCount }).map((_, idx) => {
          const existing = initial?.questions?.[idx];
          const qType =
            questionTypes[idx] ??
            (existing?.question_type === "true_false"
              ? "true_false"
              : "multiple_choice");

          return (
            <div key={idx} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  Question {idx + 1}
                </p>
                <select
                  name="qType"
                  aria-label={`Question ${idx + 1} type`}
                  value={qType}
                  onChange={(e) =>
                    setQuestionTypes((prev) => ({
                      ...prev,
                      [idx]:
                        e.target.value === "true_false"
                          ? "true_false"
                          : "multiple_choice",
                    }))
                  }
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs shadow-sm"
                >
                  <option value="multiple_choice">Multiple Choice</option>
                  <option value="true_false">True or False</option>
                </select>
              </div>

              <Input
                name="qPrompt"
                placeholder="Enter question prompt"
                defaultValue={existing?.prompt ?? ""}
              />

              {qType === "true_false" ? (
                <>
                  <input type="hidden" name="qChoice0" value="True" />
                  <input type="hidden" name="qChoice1" value="False" />
                  <input type="hidden" name="qChoice2" value="" />
                  <input type="hidden" name="qChoice3" value="" />
                  <p className="rounded bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    Options locked to: <strong>True</strong> /{" "}
                    <strong>False</strong>
                  </p>
                </>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    name="qChoice0"
                    placeholder="Choice A"
                    defaultValue={existing?.options_json?.[0] ?? ""}
                  />
                  <Input
                    name="qChoice1"
                    placeholder="Choice B"
                    defaultValue={existing?.options_json?.[1] ?? ""}
                  />
                  <Input
                    name="qChoice2"
                    placeholder="Choice C (optional)"
                    defaultValue={existing?.options_json?.[2] ?? ""}
                  />
                  <Input
                    name="qChoice3"
                    placeholder="Choice D (optional)"
                    defaultValue={existing?.options_json?.[3] ?? ""}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Correct Answer</Label>
                  <select
                    name="qCorrect"
                    defaultValue={String(
                      qType === "true_false"
                        ? Math.min(1, existing?.correct_option_index ?? 0)
                        : (existing?.correct_option_index ?? 0)
                    )}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                  >
                    {qType === "true_false" ? (
                      <>
                        <option value="0">True</option>
                        <option value="1">False</option>
                      </>
                    ) : (
                      <>
                        <option value="0">Choice A</option>
                        <option value="1">Choice B</option>
                        <option value="2">Choice C</option>
                        <option value="3">Choice D</option>
                      </>
                    )}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Explanation (optional)</Label>
                  <Input
                    name="qExplanation"
                    placeholder="Shown when explanations are enabled"
                    defaultValue={existing?.explanation ?? ""}
                  />
                </div>
              </div>
            </div>
          );
        })}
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
          {isPending ? "Saving…" : "Save Assessment"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.assessments}>Cancel</Link>
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
