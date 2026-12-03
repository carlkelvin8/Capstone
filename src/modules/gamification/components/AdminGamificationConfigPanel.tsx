"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  saveConfigurableBadgeAction,
  saveLevelThresholdAction,
  updateGamificationLimitsAction,
} from "../actions";
import type {
  ConfigurableBadgeRecord,
  GamificationLimits,
  LevelThresholdRecord,
} from "../types";

interface AdminGamificationConfigPanelProps {
  limits: GamificationLimits;
  thresholds: LevelThresholdRecord[];
  badges: ConfigurableBadgeRecord[];
}

export function AdminGamificationConfigPanel({
  limits,
  thresholds,
  badges,
}: AdminGamificationConfigPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleSaveLimits(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await updateGamificationLimitsAction(fd);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to update reward limits.");
        return;
      }
      setNotice("Administrator XP limits saved.");
      router.refresh();
    });
  }

  function handleSaveThreshold(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await saveLevelThresholdAction(fd);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to save level threshold.");
        return;
      }
      setNotice("Level threshold saved.");
      e.currentTarget.reset();
      router.refresh();
    });
  }

  function handleSaveBadge(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    const fd = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await saveConfigurableBadgeAction(fd);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to save badge.");
        return;
      }
      setNotice("Achievement badge policy saved.");
      e.currentTarget.reset();
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <ErrorState title="Configuration error" message={errorMessage} />
      ) : null}
      {notice ? (
        <p
          role="status"
          className="rounded-md border bg-secondary/50 px-4 py-2.5 text-sm font-medium"
        >
          {notice}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Teacher Reward Caps</CardTitle>
          <CardDescription>
            Maximum XP rewards teachers may assign per quest, challenge,
            assessment, or milestone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveLimits} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="maxQuestXp">Max Quest XP</Label>
              <Input
                id="maxQuestXp"
                name="maxQuestXp"
                type="number"
                min={0}
                max={10000}
                defaultValue={limits.maxQuestXp}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxMiniGameXp">Max Mini-Game XP</Label>
              <Input
                id="maxMiniGameXp"
                name="maxMiniGameXp"
                type="number"
                min={0}
                max={10000}
                defaultValue={limits.maxMiniGameXp}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxAssessmentXp">Max Assessment XP</Label>
              <Input
                id="maxAssessmentXp"
                name="maxAssessmentXp"
                type="number"
                min={0}
                max={10000}
                defaultValue={limits.maxAssessmentXp}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxMilestoneXp">Max Milestone XP</Label>
              <Input
                id="maxMilestoneXp"
                name="maxMilestoneXp"
                type="number"
                min={0}
                max={10000}
                defaultValue={limits.maxMilestoneXp}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={isPending}>
                Save Reward Limits
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configurable Level Thresholds</CardTitle>
          <CardDescription>
            Verified student XP totals map dynamically to these level tiers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y rounded-md border text-sm">
            {thresholds.map((t) => (
              <div
                key={t.level}
                className="flex items-center justify-between px-3 py-2"
              >
                <span className="font-medium">
                  Level {t.level} · {t.title}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {t.minXp} XP
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSaveThreshold}
            className="grid gap-3 pt-2 sm:grid-cols-4 sm:items-end"
          >
            <div className="space-y-1">
              <Label htmlFor="level" className="text-xs">
                Level #
              </Label>
              <Input
                id="level"
                name="level"
                type="number"
                min={1}
                required
                placeholder="7"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="title" className="text-xs">
                Title
              </Label>
              <Input
                id="title"
                name="title"
                required
                placeholder="Curriculum Legend"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="minXp" className="text-xs">
                Minimum XP
              </Label>
              <Input
                id="minXp"
                name="minXp"
                type="number"
                min={0}
                required
                placeholder="2300"
              />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit" size="sm" variant="outline" disabled={isPending}>
                Add / Update Level Tier
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configurable Achievement Badges</CardTitle>
          <CardDescription>
            Automatically awarded when verified eligibility criteria are met.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y rounded-md border text-sm">
            {badges.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div>
                  <p className="font-medium">
                    {b.name}{" "}
                    <span className="font-mono text-xs text-muted-foreground">
                      ({b.code})
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">{b.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {b.triggerType.replace("_", " ")}: {b.triggerThreshold}
                  </Badge>
                  <Badge variant={b.isActive ? "default" : "secondary"}>
                    {b.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSaveBadge}
            className="grid gap-3 pt-2 sm:grid-cols-2"
          >
            <div className="space-y-1">
              <Label htmlFor="code" className="text-xs">
                Badge Code
              </Label>
              <Input
                id="code"
                name="code"
                required
                placeholder="QUEST_MASTER_5"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="name" className="text-xs">
                Badge Name
              </Label>
              <Input
                id="name"
                name="name"
                required
                placeholder="Quest Veteran"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="description" className="text-xs">
                Description
              </Label>
              <Input
                id="description"
                name="description"
                required
                placeholder="Complete 5 verified learning quests."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="triggerType" className="text-xs">
                Eligibility Rule
              </Label>
              <select
                id="triggerType"
                name="triggerType"
                defaultValue="quests_completed"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
              >
                <option value="xp_threshold">XP Threshold</option>
                <option value="quests_completed">Quests Completed</option>
                <option value="assessments_passed">Assessments Passed</option>
                <option value="challenges_completed">Challenges Completed</option>
                <option value="manual_quest">Quest Direct Assignment</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="triggerThreshold" className="text-xs">
                Threshold Value
              </Label>
              <Input
                id="triggerThreshold"
                name="triggerThreshold"
                type="number"
                min={0}
                defaultValue={5}
              />
            </div>
            <label className="flex items-center gap-2 text-xs sm:col-span-2">
              <input type="checkbox" name="isActive" defaultChecked />
              <span>Badge active and eligible for automatic award</span>
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" variant="outline" disabled={isPending}>
                Save Achievement Badge
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
