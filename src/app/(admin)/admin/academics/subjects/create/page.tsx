import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { SubjectForm } from "@/modules/academic-management/components/SubjectForm";
import { getAcademicCatalog } from "@/modules/academic-management/service";

export default async function AdminCreateSubjectRoute() {
  const session = await requireRole(["admin"]);
  const catalog = await getAcademicCatalog(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Subject"
        description="Create a configurable curriculum subject and associate grade levels."
      />
      <SubjectForm gradeLevels={catalog.gradeLevels} />
    </div>
  );
}
