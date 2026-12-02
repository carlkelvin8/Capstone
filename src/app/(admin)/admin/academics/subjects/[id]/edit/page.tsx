import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { SubjectForm } from "@/modules/academic-management/components/SubjectForm";
import {
  getAcademicCatalog,
  getSubjectDetail,
} from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminEditSubjectRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const [subject, catalog] = await Promise.all([
    getSubjectDetail(session.profile.role, id),
    getAcademicCatalog(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${subject.name}`}
        description="Update subject details, grade level associations, and availability."
      />
      <SubjectForm initial={subject} gradeLevels={catalog.gradeLevels} />
    </div>
  );
}
