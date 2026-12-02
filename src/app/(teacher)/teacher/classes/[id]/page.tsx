import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { CLASSROOM_ROUTES } from "@/modules/classroom-management/routes";
import { getAuthorizedTeacherClassroom } from "@/modules/classroom-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherClassDetailRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const classroom = await getAuthorizedTeacherClassroom(
    session.userId,
    session.profile.role,
    id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={classroom.name}
        description={`Join Code: ${classroom.join_code}`}
        primaryAction={
          <Button asChild variant="outline">
            <Link href={CLASSROOM_ROUTES.teacherList}>Back to My Classes</Link>
          </Button>
        }
      />

      <ClassroomSubNav classroomId={classroom.id} />

      <Card>
        <CardHeader>
          <CardTitle>Classroom Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Subject</p>
            <p className="mt-1 font-medium">{classroom.subject?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Grade Level</p>
            <p className="mt-1">{classroom.grade_level?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">School Year</p>
            <p className="mt-1">{classroom.school_year?.label ?? "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge
              variant={classroom.is_archived ? "outline" : "secondary"}
              className="mt-1"
            >
              {classroom.is_archived ? "Archived" : "Active"}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
