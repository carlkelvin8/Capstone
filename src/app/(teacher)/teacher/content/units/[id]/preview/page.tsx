import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { requireRole } from "@/modules/authentication/auth";
import { StudentPreviewBanner } from "@/modules/learning-content/components/StudentPreviewBanner";
import { LEARNING_CONTENT_ROUTES } from "@/modules/learning-content/routes";
import { getAuthorizedUnitDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherPreviewUnitRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const unit = await getAuthorizedUnitDetail(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <StudentPreviewBanner
        backHref={LEARNING_CONTENT_ROUTES.unitDetail(unit.id)}
        contentType="Subject Module"
        status={unit.status}
        version={unit.version}
      />
      <Card>
        <CardHeader>
          <CardTitle>{unit.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-muted-foreground">{unit.summary}</p>
          <div>
            <h3 className="font-semibold">What you will learn</h3>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              {unit.objectives.map((o, idx) => (
                <li key={idx}>{o}</li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
