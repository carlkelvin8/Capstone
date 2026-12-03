import { LessonMaterials } from "@/modules/learning-content/components/LessonMaterials";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { requireRole } from "@/modules/authentication/auth";
import { StudentPreviewBanner } from "@/modules/learning-content/components/StudentPreviewBanner";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedLessonDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherPreviewLessonRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const lesson = await getAuthorizedLessonDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <StudentPreviewBanner
        backHref={LEARNING_CONTENT_ROUTES.lessonDetail(lesson.id)}
        contentType="Lesson"
        status={lesson.status}
        version={lesson.version}
      />
      <Card>
        <CardHeader>
          <CardTitle>{lesson.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {lesson.instructions ? (
            <div className="rounded-md border bg-muted/30 p-3">
              <p className="font-medium">Instructions</p>
              <p className="mt-1 text-muted-foreground">{lesson.instructions}</p>
            </div>
          ) : null}
          <div className="whitespace-pre-wrap leading-relaxed">
            {lesson.body_markdown}
          </div>
          <LessonMaterials urls={lesson.resource_urls ?? []} imageUrl={lesson.image_url} />
        </CardContent>
      </Card>
    </div>
  );
}
