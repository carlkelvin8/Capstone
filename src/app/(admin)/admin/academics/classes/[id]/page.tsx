import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { EmptyState } from "@/shared/ui/empty-state";
import { requireRole } from "@/modules/authentication/auth";
import { EnrollStudentForm } from "@/modules/academic-management/components/EnrollStudentForm";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { getAdminClassroomDetail } from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminClassDetailRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const { classroom, enrolledStudents, availableStudents } =
    await getAdminClassroomDetail(session.profile.role, id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={classroom.name}
        description={`Join Code: ${classroom.join_code}`}
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.classEdit(classroom.id)}>
              Edit Classroom
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Classroom Assignment</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Teacher</p>
            <p className="mt-1 font-medium">
              {classroom.teacher?.full_name ?? "Unassigned"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Grade Level</p>
            <p className="mt-1">{classroom.grade_level?.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Subject</p>
            <p className="mt-1">{classroom.subject?.name ?? "—"}</p>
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

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Enroll Student</h2>
        <EnrollStudentForm
          classroomId={classroom.id}
          availableStudents={availableStudents}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">
          Enrolled Students ({enrolledStudents.length})
        </h2>
        {enrolledStudents.length === 0 ? (
          <EmptyState
            title="No students enrolled"
            description="Enroll students above or share the classroom join code."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Email</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrolledStudents.map((student) => (
                <TableRow key={student.id}>
                  <TableCell className="font-medium">
                    {student.full_name}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {student.email}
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
