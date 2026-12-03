import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getCmsHubSummary } from "@/modules/learning-content/service";

export default async function TeacherContentHubRoute() {
  const session = await requireRole(["teacher", "admin"]);
  const counts = await getCmsHubSummary(session.userId, session.profile.role);

  const sections = [
    {title:"Question Bank & Auto-Quiz Builder",description:"Save reusable questions, import CSV, and generate random quizzes.",count:0,href:"/teacher/content/question-bank",cta:"Open question bank"},
    {
      title: "Subject Modules",
      description: "Organize academic topics with learning objectives and game worlds.",
      count: counts.unitsCount,
      href: LEARNING_CONTENT_ROUTES.units,
      cta: "Open modules",
    },
    {
      title: "Lessons",
      description: "Upload lesson documents, images, videos, and audio with guided learning activities.",
      count: counts.lessonsCount,
      href: LEARNING_CONTENT_ROUTES.lessons,
      cta: "Open lessons",
    },
    {
      title: "Quests",
      description: "Configure quest dialogue, prerequisites, required lessons, and rewards.",
      count: counts.questsCount,
      href: LEARNING_CONTENT_ROUTES.quests,
      cta: "Open quests",
    },
    {
      title: "Mini-Games",
      description: "Configure matching, sorting, sequencing, and quiz templates.",
      count: counts.miniGamesCount,
      href: LEARNING_CONTENT_ROUTES.miniGames,
      cta: "Open mini-games",
    },
    {
      title: "Assessments",
      description: "Author diagnostic, formative, and summative questions with passing rules.",
      count: counts.assessmentsCount,
      href: LEARNING_CONTENT_ROUTES.assessments,
      cta: "Open assessments",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Content Management"
        description="Author curriculum units, lessons, quests, mini-games, and assessments without programming."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
