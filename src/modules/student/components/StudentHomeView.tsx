import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import { CHARACTER_ROUTES } from "@/modules/characters/routes";
import { STUDENT_ROUTES } from "../routes";
import type { StudentHomeDashboardData } from "../service";
import { WorldSelectionGrid } from "./WorldSelectionGrid";

interface StudentHomeViewProps {
  data: StudentHomeDashboardData;
}

export function StudentHomeView({ data }: StudentHomeViewProps) {
  const levelPercent = Math.round(
    (data.xpIntoLevel / data.xpForNextLevel) * 100
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Welcome back, Explorer"
        description="Jump back into your 2D learning world or check your quest progress."
        primaryAction={
          <Button asChild size="lg">
            <Link href={data.continueHref}>Continue Learning</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Current Level
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-2xl font-semibold">Level {data.level}</p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary"
                style={{ width: `${levelPercent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {data.xpIntoLevel} / {data.xpForNextLevel} XP to Level{" "}
              {data.level + 1}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Experience
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{data.totalXp} XP</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Available Worlds
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-baseline justify-between">
            <p className="text-2xl font-semibold">{data.worlds.length}</p>
            <Link
              href={STUDENT_ROUTES.worlds}
              className="text-xs font-medium text-primary hover:underline"
            >
              Browse all
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            {data.selectedCharacter ? (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border bg-muted/20 p-1">
                <Image
                  src={data.selectedCharacter.portraitPath}
                  alt={`${data.selectedCharacter.name} portrait`}
                  width={48}
                  height={48}
                  unoptimized
                  style={{ imageRendering: "pixelated" }}
                  className="h-12 w-12 object-contain"
                />
              </div>
            ) : null}
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Active Adventurer
              </p>
              <p className="text-sm font-semibold">
                {data.selectedCharacter
                  ? data.selectedCharacter.name
                  : "Choose your playable character"}
              </p>
              {data.selectedCharacter ? (
                <p className="text-xs text-muted-foreground">
                  {data.selectedCharacter.theme}
                </p>
              ) : null}
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={CHARACTER_ROUTES.select}>
              {data.selectedCharacter ? "Change Character" : "Choose Character"}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your Learning Worlds</h2>
          <Link
            href={STUDENT_ROUTES.worlds}
            className="text-sm font-medium text-primary hover:underline"
          >
            View all worlds
          </Link>
        </div>
        <WorldSelectionGrid worlds={data.worlds.slice(0, 3)} />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Recent Learning Progress</h2>
          <Link
            href={STUDENT_ROUTES.progress}
            className="text-sm font-medium text-primary hover:underline"
          >
            Full progress
          </Link>
        </div>
        {data.recentProgress.length === 0 ? (
          <EmptyState
            title="No quests started yet"
            description="Select a learning world to start your first quest."
          />
        ) : (
          <div className="divide-y rounded-lg border bg-card">
            {data.recentProgress.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{item.questTitle}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.xpEarned} XP earned
                  </p>
                </div>
                <Badge
                  variant={item.status === "completed" ? "default" : "secondary"}
                  className="capitalize"
                >
                  {item.status.replace("_", " ")}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
