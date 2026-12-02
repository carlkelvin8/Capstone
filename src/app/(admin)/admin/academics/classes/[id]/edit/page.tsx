import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AdminClassForm } from "@/modules/academic-management/components/AdminClassForm";
import {
  getAdminClassroomDetail,
  getClassroomFormOptions,
} from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminEditClassRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const [{ classroom }, options] = await Promise.all([
    getAdminClassroomDetail(session.profile.role, id),
    getClassroomFormOptions(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${classroom.name}`}
        description="Update teacher assignment, grade level, subject, or archive status."
      />
      <AdminClassForm
        initial={classroom}
        teachers={options.teachers}
        gradeLevels={options.gradeLevels}
        subjects={options.subjects}
        schoolYears={options.schoolYears}
      />
    </div>
  );
}
