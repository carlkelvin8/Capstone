"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveLessonCmsAction, uploadEducationalAssetAction } from "../actions";
import type { LessonCmsRecord } from "../db";
import { LEARNING_CONTENT_ROUTES } from "../routes";

interface LessonFormProps {
  initial?: LessonCmsRecord;
  units: Array<{ id: string; title: string }>;
}

export function LessonForm({ initial, units }: LessonFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? "");
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setUploading(true);
    const fd = new FormData();
    fd.set("file", file);
    const res = await uploadEducationalAssetAction(fd);
    setUploading(false);
    if (!res.ok || !res.data) {
      setErrorMessage(res.error?.message ?? "File upload failed.");
      return;
    }
    setImageUrl(res.data.publicUrl);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await saveLessonCmsAction(formData);
      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save lesson.");
        return;
      }
      router.push(LEARNING_CONTENT_ROUTES.lessonDetail(res.data.id));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="imageUrl" value={imageUrl} />
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="moduleId">Learning Unit</Label>
        <select
          id="moduleId"
          name="moduleId"
          defaultValue={initial?.module_id ?? units[0]?.id ?? ""}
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

      <div className="grid grid-cols-2 gap-4">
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
          Educational Image (PNG, JPEG, WEBP, or PDF up to 5 MB)
        </Label>
        <Input
          id="assetUpload"
          type="file"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={handleFileChange}
          disabled={uploading}
        />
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
          defaultValue={(initial?.resource_urls ?? []).join("\n")}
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

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending || uploading}>
          {isPending ? "Saving..." : "Save Lesson"}
        </Button>
        <Button asChild variant="outline">
          <Link href={LEARNING_CONTENT_ROUTES.lessons}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
