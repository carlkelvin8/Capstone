"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ActionFeedback, UnsavedChangesNotice } from "@/shared/ui/action-feedback";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { announceSaved } from "@/shared/ui/save-confirmation";
import {
  confirmLeavePage,
  useUnsavedChangesGuard,
} from "@/shared/ui/use-unsaved-changes-guard";
import {
  generateBankQuiz,
  importBankQuestions,
  saveBankQuestion,
} from "../question-bank-actions";

interface QuestionBankToolsProps {
  subjects: Array<{ id: string; name: string }>;
}

const CSV_HEADERS =
  "subject_id,topic,difficulty,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation";

export function QuestionBankTools({ subjects }: QuestionBankToolsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [questionDirty, setQuestionDirty] = useState(false);
  const [builderDirty, setBuilderDirty] = useState(false);
  const [pendingLabel, setPendingLabel] = useState("");
  const [csv, setCsv] = useState("");

  useUnsavedChangesGuard(questionDirty || builderDirty || Boolean(csv));

  const fieldClassName = "block w-full min-w-0 rounded border bg-background p-2";
  const subjectSelect = (
    <label className="block">
      Subject
      <select className={fieldClassName} name="subjectId" required>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            {subject.name}
          </option>
        ))}
      </select>
    </label>
  );
  const difficultySelect = (
    <label className="block">
      Difficulty
      <select className={fieldClassName} name="difficulty">
        <option>easy</option>
        <option>medium</option>
        <option>hard</option>
      </select>
    </label>
  );

  function runAction(label: string, work: () => Promise<void>) {
    if (pending) return;
    setPendingLabel(label);
    startTransition(async () => {
      setMessage("");
      setError("");
      try {
        await work();
        router.refresh();
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : "Action failed.";
        setError(`${detail} Your inputs are still here. Review them and try again.`);
      }
    });
  }

  function handleQuestionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    runAction("Saving question…", async () => {
      await saveBankQuestion(formData);
      setMessage("Question saved.");
      setQuestionDirty(false);
      form.reset();
    });
  }

  function handleQuizSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((questionDirty || csv) && !confirmLeavePage()) return;
    const formData = new FormData(event.currentTarget);

    runAction("Generating quiz…", async () => {
      const href = await generateBankQuiz(formData);
      setBuilderDirty(false);
      announceSaved("Quiz draft created. Review its questions before publishing.");
      router.push(href);
    });
  }

  async function handleCsvFileChange(file?: File) {
    if (!file) return;
    if (file.size > 500_000) {
      setError("CSV exceeds 500 KB. Choose a smaller file.");
      return;
    }

    try {
      setCsv(await file.text());
      setError("");
    } catch {
      setError("Could not read the CSV file. Choose it again.");
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      {error ? <ErrorState title="Action failed" message={error} /> : null}
      {message ? <ActionFeedback state="success" message={message} /> : null}
      {pending ? <ActionFeedback state="pending" message={pendingLabel} /> : null}
      {questionDirty || builderDirty || csv ? <UnsavedChangesNotice /> : null}

      <fieldset disabled={pending} className="min-w-0 space-y-6">
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <form
            onChange={() => setQuestionDirty(true)}
            onSubmit={handleQuestionSubmit}
            className="min-w-0 space-y-3 rounded border p-4 sm:p-5"
          >
            <h2 className="text-lg font-semibold">Save reusable question</h2>
            {subjectSelect}
            <label className="block">
              Topic
              <input
                className={fieldClassName}
                name="topic"
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            {difficultySelect}
            <label className="block">
              Question
              <textarea
                className={fieldClassName}
                name="prompt"
                required
                minLength={3}
                maxLength={1000}
              />
            </label>
            {[1, 2, 3, 4].map((index) => (
              <label key={index} className="block">
                Option {index}
                <input
                  className={fieldClassName}
                  name="option"
                  required={index < 3}
                  maxLength={500}
                />
              </label>
            ))}
            <label className="block">
              Correct option (1–4)
              <input
                className={fieldClassName}
                name="correctAnswer"
                type="number"
                min={1}
                max={4}
                defaultValue={1}
                required
              />
            </label>
            <label className="block">
              Explanation
              <textarea
                className={fieldClassName}
                name="explanation"
                maxLength={500}
              />
            </label>
            <Button disabled={pending}>Save question</Button>
          </form>

          <form
            onChange={() => setBuilderDirty(true)}
            onSubmit={handleQuizSubmit}
            className="min-w-0 space-y-3 rounded border p-4 sm:p-5"
          >
            <h2 className="text-lg font-semibold">Auto-Quiz Builder</h2>
            <p className="text-sm text-muted-foreground">
              Creates a draft for review. Assessments select a fresh pool sample
              on each new attempt. Practice mini-games receive a private
              randomized question snapshot on each retry. Rewards default to 0
              until configured.
            </p>
            <label className="block">
              Quiz title
              <input
                className={fieldClassName}
                name="title"
                required
                minLength={3}
                maxLength={120}
              />
            </label>
            {subjectSelect}
            {difficultySelect}
            <label className="block">
              Exact topic (blank = all topics)
              <input className={fieldClassName} name="topic" />
            </label>
            <label className="block">
              Question count
              <input
                className={fieldClassName}
                type="number"
                name="count"
                min={1}
                max={50}
                defaultValue={5}
                required
              />
            </label>
            <label className="block">
              Output
              <select className={fieldClassName} name="kind">
                <option value="assessment">Assessment</option>
                <option value="mini_game">Mini-game practice</option>
              </select>
            </label>
            <Button disabled={pending}>Generate random quiz</Button>
          </form>
        </div>

        <section className="min-w-0 space-y-3 rounded border p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Bulk CSV Question Import</h2>
          <p className="text-sm">
            Required columns:
            <code className="mt-2 block break-all rounded bg-muted px-2 py-1 text-xs">
              {CSV_HEADERS}
            </code>
            <span className="mt-2 block">
              Use 1–4 for the correct answer. Up to 200 questions / 500 KB. All
              rows are validated before saving.
            </span>
          </p>
          <a
            className="text-sm underline"
            download="question-bank-template.csv"
            href={
              "data:text/csv;charset=utf-8," +
              encodeURIComponent(
                `${CSV_HEADERS}\n${subjects[0]?.id ?? "SUBJECT_UUID"},Fractions,medium,What is one half as a decimal?,0.25,0.5,0.75,1,2,Divide one by two.\n`
              )
            }
          >
            Download question CSV template
          </a>
          <input
            aria-label="Question CSV file"
            className="block max-w-full"
            type="file"
            accept=".csv,text/csv"
            disabled={pending}
            onChange={(event) => {
              void handleCsvFileChange(event.target.files?.[0]);
            }}
          />
          <textarea
            aria-label="Question CSV content"
            className={fieldClassName}
            rows={5}
            value={csv}
            onChange={(event) => setCsv(event.target.value)}
          />
          <Button
            disabled={pending || !csv}
            onClick={() =>
              runAction("Importing questions…", async () => {
                setMessage(await importBankQuestions(csv));
                setCsv("");
              })
            }
          >
            Import questions
          </Button>
        </section>
      </fieldset>
    </div>
  );
}
