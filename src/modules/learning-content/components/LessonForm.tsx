"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { announceSaved } from "@/shared/ui/save-confirmation";
import { useFormDirty } from "@/shared/ui/use-form-dirty";
import { Button } from "@/shared/ui/button";
import { ActionFeedback, UnsavedChangesNotice } from "@/shared/ui/action-feedback";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveLessonCmsAction } from "../actions";
import { MEDIA_ACCEPT } from "../media-validation";
import type { LessonCmsRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";
import { useUnsavedChangesGuard } from "@/shared/ui/use-unsaved-changes-guard";

interface LessonFormProps {
  initial?: LessonCmsRecord;
  units: Array<{ id: string; title: string }>;
  moduleId?: string;
}

export function LessonForm({ initial, units, moduleId }: LessonFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyForm = useFormDirty(setIsDirty);
  useUnsavedChangesGuard(isDirty || isPending, isPending ? "Your save is finishing. Leave this page?" : undefined);
  const [imageUrl] = useState(initial?.image_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [attachments, setAttachments] = useState<string[]>((initial?.resource_urls ?? []).filter(url => url.startsWith("/api/learning-assets/")));

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setErrorMessage(null);
    setIsDirty(true);
    setSuccessMessage(null);
    setUploading(true);
    try {
      if (attachments.length + files.length > 30) throw new Error("Attach at most 30 files per lesson.");
      for (const file of files) {
        const fd = new FormData();
        fd.set("file", file);
        const response = await fetch("/api/learning-assets", { method: "POST", body: fd });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "File upload failed.");
        setAttachments(current => [...current, result.url]);
      }
    } catch (error) {
        setErrorMessage(`${error instanceof Error ? error.message : "File upload failed."} Check the file and try again.`);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        const res = await saveLessonCmsAction(formData);
        if (!res.ok || !res.data) {
          setErrorMessage(`${res.error?.message ?? "Could not save the lesson."} Your edits are still here. Review the form and try again.`);
          return;
        }
        setIsDirty(false);
        setSuccessMessage("Lesson saved. Opening the lesson…");
        announceSaved("Lesson saved successfully.");
        router.push(LEARNING_CONTENT_ROUTES.lessonDetail(res.data.id));
        router.refresh();
      } catch {
        setErrorMessage("Could not save the lesson because the connection was interrupted. Your edits are still here; check your connection and try again.");
      }
    });
  }

  return (
    <form {...dirtyForm} onSubmit={handleSubmit} className="content-editor-form max-w-xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="imageUrl" value={imageUrl} />
      {attachments.map(url => <input key={url} type="hidden" name="attachmentUrls" value={url} />)}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}
      {successMessage ? <ActionFeedback state="success" message={successMessage} /> : null}
      {isDirty && !isPending && !uploading ? <UnsavedChangesNotice /> : null}
      {isPending && !successMessage ? <ActionFeedback state="pending" message="Saving lesson… Keep this page open." /> : null}

      <fieldset disabled={isPending || Boolean(successMessage)} className="min-w-0 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="moduleId">Subject Module</Label>
        <select
          id="moduleId"
          name="moduleId"
          defaultValue={initial?.module_id ?? moduleId ?? units[0]?.id ?? ""}
          required
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.title}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="title">Lesson Title</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Understanding Numerators and Denominators"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="orderIndex">Lesson Order</Label>
          <Input
            id="orderIndex"
            name="orderIndex"
            type="number"
            min={1}
            defaultValue={initial?.order_index ?? 1}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="estimatedMinutes">Estimated Minutes</Label>
          <Input
            id="estimatedMinutes"
            name="estimatedMinutes"
            type="number"
            min={1}
            max={180}
            defaultValue={initial?.estimated_minutes ?? 10}
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="instructions">Student Instructions</Label>
        <textarea
          id="instructions"
          name="instructions"
          rows={2}
          defaultValue={initial?.instructions ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="Read the guided notes and review the diagram before starting the quest challenge."
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bodyMarkdown">Lesson Content</Label>
        <textarea
          id="bodyMarkdown"
          name="bodyMarkdown"
          rows={6}
          required
          defaultValue={initial?.body_markdown ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assetUpload">
          Lesson files and media
        </Label>
        <Input
          id="assetUpload"
          type="file"
          accept={MEDIA_ACCEPT}
          multiple
          onChange={handleFileChange}
          disabled={uploading || isPending}
        />
        <p className="text-xs text-muted-foreground">PDF, DOCX, PPTX, XLSX, TXT, images, video (MP4/WebM), and audio (MP3/WAV/OGG). Up to 25 MB per file, or 100 MB per video. Up to 30 attachments.</p>
        {uploading ? <p role="status" className="text-sm">Uploading files…</p> : null}
        <ul className="space-y-2 text-sm">
          {attachments.map(url => <li key={url} className="flex items-center justify-between gap-3 rounded border p-2">
            <a href={url} target="_blank" rel="noopener noreferrer" className="truncate underline">{url.split("/").pop()?.slice(37)}</a>
            <Button type="button" variant="outline" size="sm" disabled={uploading || isPending} onClick={() => { setIsDirty(true); setAttachments(current => current.filter(item => item !== url)); }}>Remove</Button>
          </li>)}
        </ul>
        {imageUrl ? (
          <p className="text-xs text-muted-foreground break-all">
            Attached: {imageUrl}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="resourceUrlsText">
          Approved Resource Links (one URL per line)
        </Label>
        <textarea
          id="resourceUrlsText"
          name="resourceUrlsText"
          rows={2}
          defaultValue={(initial?.resource_urls ?? []).filter(url => !url.startsWith("/api/learning-assets/")).join("\n")}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="https://example.edu/fraction-guide"
        />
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
        <Button type="submit" disabled={isPending || uploading}>
          {isPending ? "Saving…" : "Save Lesson"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.lessons}>Cancel</Link>
        </Button>
      </div>
      </fieldset>
    </form>
  );
}
