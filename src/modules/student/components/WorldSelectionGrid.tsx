import Link from "next/link";
import { Compass } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import type { StudentWorldSummary } from "../db";
import { STUDENT_ROUTES } from "../routes";

interface WorldSelectionGridProps {
  worlds: StudentWorldSummary[];
}

export function WorldSelectionGrid({ worlds }: WorldSelectionGridProps) {
  if (worlds.length === 0) {
    return (
      <EmptyState
        title="No learning worlds available"
        description="Worlds unlocked by your enrolled classrooms will appear here."
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {worlds.map((world) => (
        <Card key={world.id} className="flex flex-col justify-between">
          <CardHeader className="space-y-3">
            <div className="flex h-24 items-center justify-center rounded-md border bg-secondary/40">
              <Compass
                className="h-8 w-8 text-primary"
                aria-hidden="true"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline">{world.subjectName}</Badge>
              <Badge variant="secondary">
                {world.isActive ? "Available" : "Locked"}
              </Badge>
            </div>
            <CardTitle>{world.title}</CardTitle>
            <CardDescription>
              {world.description ?? "Explore interactive quests and lessons."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-1.5 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <span>
                  {world.unitCount} unit(s) · {world.totalQuests} quest(s)
                </span>
                <span className="font-medium text-foreground">
                  {world.completionPercent}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${world.completionPercent}%` }}
                />
              </div>
            </div>

            <Button asChild className="w-full" variant="outline">
              <Link href={STUDENT_ROUTES.worldDetail(world.id)}>
                Explore World
              </Link>
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
