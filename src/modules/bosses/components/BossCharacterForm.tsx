"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveBossCharacterAction } from "../actions";
import type { BossCharacterRecord } from "../db";
import { ALL_DEFAULT_BOSSES } from "../registry";
import { BOSS_ROUTES } from "../routes";

interface BossCharacterFormProps {
  initial?: BossCharacterRecord;
  subjects: Array<{ id: string; code: string; name: string }>;
  gameWorlds: Array<{ id: string; title: string }>;
}

export function BossCharacterForm({
  initial,
  subjects,
  gameWorlds,
}: BossCharacterFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [portraitAsset, setPortraitAsset] = useState(
    initial?.portrait_asset ?? ALL_DEFAULT_BOSSES[0]!.portraitPath
  );
  const [gameplayAsset, setGameplayAsset] = useState(
    initial?.gameplay_asset ?? ALL_DEFAULT_BOSSES[0]!.gameplayTexturePath
  );

  function handlePresetChange(slug: string) {
    const preset = ALL_DEFAULT_BOSSES.find((b) => b.slug === slug);
    if (!preset) return;
    setPortraitAsset(preset.portraitPath);
    setGameplayAsset(preset.gameplayTexturePath);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await saveBossCharacterAction(fd);
      if (!res.ok || !res.data) {
        setErrorMessage(res.error?.message ?? "Failed to save boss.");
        return;
      }
      router.push(BOSS_ROUTES.adminDetail(res.data.id));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      {errorMessage ? (
        <ErrorState title="Save failed" message={errorMessage} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">Boss Name</Label>
          <Input
            id="name"
            name="name"
            required
            defaultValue={initial?.name ?? ""}
            placeholder="Knowledge Golem"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="slug">Boss Identifier Slug</Label>
          <Input
            id="slug"
            name="slug"
            required
            defaultValue={initial?.slug ?? ""}
            placeholder="knowledge-golem"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description &amp; Theme</Label>
        <textarea
          id="description"
          name="description"
          rows={3}
          required
          defaultValue={initial?.description ?? ""}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="subjectId">Associated Subject</Label>
          <select
            id="subjectId"
            name="subjectId"
            defaultValue={initial?.subject_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
          >
            <option value="">General / Unassigned</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="gameMapId">Associated Game World</Label>
          <select
            id="gameMapId"
            name="gameMapId"
            defaultValue={initial?.game_map_id ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
          >
            <option value="">Optional</option>
            {gameWorlds.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="presetArtwork">Artwork Preset</Label>
        <select
          id="presetArtwork"
          defaultValue={initial?.slug ?? "knowledge-golem"}
          onChange={(e) => handlePresetChange(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
        >
          {ALL_DEFAULT_BOSSES.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name} Artwork
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="portraitAsset">Portrait Asset Path</Label>
          <Input
            id="portraitAsset"
            name="portraitAsset"
            value={portraitAsset}
            onChange={(e) => setPortraitAsset(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gameplayAsset">Gameplay Sprite Path</Label>
          <Input
            id="gameplayAsset"
            name="gameplayAsset"
            value={gameplayAsset}
            onChange={(e) => setGameplayAsset(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="visualEffectType">Visual Particle Effect</Label>
          <select
            id="visualEffectType"
            name="visualEffectType"
            defaultValue={initial?.visual_effect_type ?? "blue_math_energy"}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
          >
            <option value="blue_math_energy">Blue Mathematical Energy</option>
            <option value="nature_leaf_energy">Nature &amp; Leaf Energy</option>
            <option value="purple_arcane_letters">
              Purple Arcane Energy &amp; Letters
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="defaultVisualHealth">Default Visual HP</Label>
          <Input
            id="defaultVisualHealth"
            name="defaultVisualHealth"
            type="number"
            min={10}
            max={1000}
            defaultValue={initial?.default_visual_health ?? 100}
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={initial?.is_active ?? true}
        />
        <span>Available for teacher boss assessments</span>
      </label>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save Boss Character"}
        </Button>
        <Button asChild variant="outline">
          <Link href={BOSS_ROUTES.adminIndex}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
