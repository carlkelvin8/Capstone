import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getTeacherClassrooms } from "../service";
import { ClassroomTable } from "../components/ClassroomTable";

interface ClassroomsPageProps {
  teacherId: string;
  actorRole: UserRole;
}

export async function ClassroomsPage({
  teacherId,
  actorRole,
}: ClassroomsPageProps) {
  const classrooms = await getTeacherClassrooms(teacherId, actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classroom Management"
        description="Organize K–12 sections, student enrollments, and join codes."
      />
      <ClassroomTable classrooms={classrooms} />
    </div>
  );
}
