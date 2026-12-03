import { Badge } from "@/shared/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { requireRole } from "@/modules/authentication/auth";
import { getStudentGamificationProfile } from "@/modules/gamification/service";
import { StudentProgressSubNav } from "@/modules/student/components/StudentProgressSubNav";

export default async function StudentAchievementsRoute() {
  const session = await requireRole(["student"]);
  const profile = await getStudentGamificationProfile(
    session.userId,
    session.userId,
    session.profile.role
  );

  const earnedBadgeIds = new Set(profile.earnedBadges.map((b) => b.badgeId));
  const levelPercent = Math.min(
    100,
    Math.round((profile.xpIntoLevel / Math.max(1, profile.xpForNextLevel)) * 100)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Achievements & XP"
        description="Verified level progression, automatically awarded achievements, and your learning reward ledger."
      />
      <StudentProgressSubNav />

      <Card className="rpg-progress-header">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">
              Level {profile.level} · {profile.levelTitle}
            </CardTitle>
            <Badge variant="secondary">{profile.totalXp} Verified XP</Badge>
          </div>
          <CardDescription>
            {profile.xpIntoLevel} / {profile.xpForNextLevel} XP toward Level{" "}
            {profile.level + 1}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            role="progressbar"
            aria-label="Level progress"
            aria-valuenow={levelPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${levelPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Unlocked Achievements ({profile.earnedBadges.length})
        </h2>
        {profile.earnedBadges.length === 0 ? (
          <EmptyState
            title="No achievements unlocked yet"
            description="Achievements are awarded automatically when you complete quests, challenges, and assessments."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profile.earnedBadges.map((badge) => (
              <Card key={badge.id} className="rpg-achievement">
                <CardHeader>
                  <CardTitle className="text-base">{badge.name}</CardTitle>
                  <CardDescription>{badge.description}</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Awarded automatically on{" "}
                  {new Date(badge.awardedAt).toLocaleDateString()}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {profile.availableBadges.some((b) => !earnedBadgeIds.has(b.id)) ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Available Milestones</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {profile.availableBadges
              .filter((b) => !earnedBadgeIds.has(b.id))
              .map((badge) => (
                <Card key={badge.id} className="rpg-achievement-locked bg-muted/20">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm">{badge.name}</CardTitle>
                      <Badge variant="outline" className="text-xs">
                        Locked
                      </Badge>
                    </div>
                    <CardDescription className="text-xs">
                      {badge.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Verified XP History</h2>
        {profile.transactions.length === 0 ? (
          <EmptyState
            title="No XP transactions recorded yet"
            description="Every quest, challenge, and assessment reward will be logged here."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Activity</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>XP</TableHead>
                <TableHead>Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profile.transactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="font-medium">{tx.reason}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {tx.sourceType.replace("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    +{tx.xpDelta} XP
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
