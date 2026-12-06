"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { createWorldAction, updateWorldAction } from "../actions";
import type { GameWorldRecord, SubjectRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface GameWorldFormProps {
  initial?: GameWorldRecord;
  subjects: SubjectRecord[];
}

export function GameWorldForm({ initial, subjects }: GameWorldFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isEdit = Boolean(initial);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const res = isEdit
        ? await updateWorldAction(formData)
        : await createWorldAction(formData);

      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save game world.");
        return;
      }

      router.push(
        isEdit
          ? ACADEMIC_ROUTES.worldDetail(res.data.id)
          : ACADEMIC_ROUTES.worlds
      );
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="title">World Name</Label>
        <Input
          id="title"
          name="title"
          defaultValue={initial?.title ?? ""}
          required
          placeholder="Starter Meadow"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="slug">Slug</Label>
        <Input
          id="slug"
          name="slug"
          defaultValue={initial?.slug ?? ""}
          required
          placeholder="starter-meadow"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          name="description"
          defaultValue={initial?.description ?? ""}
          placeholder="Learning environment description"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="subjectId">Associated Subject</Label>
        <select
          id="subjectId"
          name="subjectId"
          defaultValue={initial?.subject_id ?? ""}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">General / All subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.code})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="mapTemplate">Map Template</Label>
          <Input
            id="mapTemplate"
            name="mapTemplate"
            defaultValue={initial?.map_template ?? "orthogonal-2d"}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tiledMapPath">Tiled JSON Path</Label>
          <Input
            id="tiledMapPath"
            name="tiledMapPath"
            defaultValue={initial?.tiled_map_path ?? "/maps/starter-meadow.json"}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="spawnX">Spawn X</Label>
          <Input
            id="spawnX"
            name="spawnX"
            type="number"
            min={0}
            defaultValue={initial?.spawn_x ?? 3}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="spawnY">Spawn Y</Label>
          <Input
            id="spawnY"
            name="spawnY"
            type="number"
            min={0}
            defaultValue={initial?.spawn_y ?? 5}
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="assetsJson">World Assets (JSON)</Label>
        <textarea
          id="assetsJson"
          name="assetsJson"
          rows={3}
          defaultValue={JSON.stringify(initial?.assets_json ?? {}, null, 2)}
          className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="isActive">Availability</Label>
        <select
          id="isActive"
          name="isActive"
          defaultValue={initial ? (initial.is_active ? "true" : "false") : "true"}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending
            ? "Saving..."
            : isEdit
              ? "Save changes"
              : "Create game world"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ACADEMIC_ROUTES.worlds}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
