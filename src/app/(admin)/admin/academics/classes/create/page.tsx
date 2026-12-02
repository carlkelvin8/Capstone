import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AdminClassForm } from "@/modules/academic-management/components/AdminClassForm";
import { getClassroomFormOptions } from "@/modules/academic-management/service";

export default async function AdminCreateClassRoute() {
  const session = await requireRole(["admin"]);
  const options = await getClassroomFormOptions(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Classroom"
        description="Assign a teacher, grade level, subject, and school year."
      />
      <AdminClassForm
        teachers={options.teachers}
        gradeLevels={options.gradeLevels}
        subjects={options.subjects}
        schoolYears={options.schoolYears}
      />
    </div>
  );
}
