import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedLessonDetail } from "@/modules/learning-content/service";
import { LessonMaterials } from "@/modules/learning-content/components/LessonMaterials";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherLessonDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const lesson = await getAuthorizedLessonDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={lesson.title}
        description={`Order #${lesson.order_index} · ${lesson.estimated_minutes} min`}
        primaryAction={
          <Button asChild>
            <Link href={LEARNING_CONTENT_ROUTES.lessonEdit(lesson.id)}>
              Edit Lesson
            </Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link href={LEARNING_CONTENT_ROUTES.lessonPreview(lesson.id)}>
              Preview
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Lesson Content</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex items-center gap-3">
            <Badge className="capitalize">{lesson.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              Version {lesson.version}
            </span>
          </div>
          {lesson.instructions ? (
            <div>
              <p className="font-medium">Instructions</p>
              <p className="mt-1 text-muted-foreground">{lesson.instructions}</p>
            </div>
          ) : null}
          <div>
            <p className="font-medium">Body</p>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {lesson.body_markdown}
            </p>
          </div>
          <LessonMaterials urls={lesson.resource_urls ?? []} imageUrl={lesson.image_url} />
          <Button asChild variant="outline"><Link href={`/teacher/content/mini-games/create?lessonId=${lesson.id}`}>Add Learning Activity</Link></Button>
        </CardContent>
      </Card>
    </div>
  );
}
