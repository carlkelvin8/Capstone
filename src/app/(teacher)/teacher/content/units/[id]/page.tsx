import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedUnitDetail } from "@/modules/learning-content/service";
import { getTeacherLessons } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherUnitDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const unit = await getAuthorizedUnitDetail(
    session.userId,
    session.profile.role,
    id
  );
  const lessons = (await getTeacherLessons(session.userId, session.profile.role)).filter(lesson => lesson.module_id === id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={unit.title}
        description={unit.summary}
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.unitEdit(unit.id)}>
              Edit Module
            </Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link href={LEARNING_CONTENT_ROUTES.unitPreview(unit.id)}>
              Preview
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Module Overview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex items-center gap-3">
            <Badge className="capitalize">{unit.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Version {unit.version}
            </span>
          </div>
          <div>
            <p className="font-medium">Learning Objectives</p>
            {unit.objectives.length === 0 ? (
              <p className="mt-1 text-muted-foreground">
                No learning objectives added yet.
              </p>
            ) : (
              <ul className="mt-1 list-disc pl-5 space-y-1">
                {unit.objectives.map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Lessons, materials & activities</h2>
          <Button asChild size="sm"><Link href={`/teacher/content/lessons/create?moduleId=${unit.id}`}>Add Lesson</Link></Button>
        </div>
        {lessons.length === 0 ? <p className="text-sm text-muted-foreground">Add lessons with files, videos, instructions, and practice activities. Publish the module and its lessons to make them available to students.</p> : null}
        {lessons.map(lesson => <Link key={lesson.id} href={`/teacher/content/lessons/${lesson.id}`} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 hover:border-primary"><span>{lesson.order_index}. {lesson.title}</span><span className="text-xs text-muted-foreground">{lesson.status} · {(lesson.resource_urls ?? []).length} materials →</span></Link>)}
      </section>
    </div>
  );
}
