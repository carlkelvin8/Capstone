import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getAcademicOverviewSummary } from "../service";

interface AdminAcademicsPageProps {
  actorRole: UserRole;
}

export async function AdminAcademicsPage({
  actorRole,
}: AdminAcademicsPageProps) {
  const counts = await getAcademicOverviewSummary(actorRole);

  const sections = [
    {
      title: "Grade Levels",
      description: "Configure K–12 grade levels and progression order.",
      count: counts.gradeLevelsCount,
      href: "/admin/academics/grade-levels",
      cta: "Open grade levels",
    },
    {
      title: "Subjects",
      description: "Manage curriculum subjects and subject codes.",
      count: counts.subjectsCount,
      href: "/admin/academics/subjects",
      cta: "Open subjects",
    },
    {
      title: "Classrooms",
      description: "Review active classrooms, teachers, and student rosters.",
      count: counts.activeClassroomsCount,
      href: "/admin/academics/classes",
      cta: "Open classrooms",
    },
    {
      title: "Game World Management",
      description: "Configure Tiled Map Editor worlds, templates, and assets.",
      count: counts.gameMapsCount,
      href: "/admin/academics/worlds",
      cta: "Open game worlds",
    },
    {
      title: "Boss Characters",
      description: "Configure subject-themed boss guardians, artwork, and visual effects.",
      count: counts.bossesCount,
      href: "/admin/academics/bosses",
      cta: "Open bosses",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Management"
        description="Navigate to grade levels, subjects, classrooms, and game world configuration."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.href}>
            <CardHeader>
              <div className="flex items-baseline justify-between">
                <CardTitle>{section.title}</CardTitle>
                <span className="text-sm font-semibold text-muted-foreground">
                  {section.count}
                </span>
              </div>
              <CardDescription>{section.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" size="sm">
                <Link href={section.href}>{section.cta}</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
