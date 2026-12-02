import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { GradeLevelForm } from "@/modules/academic-management/components/GradeLevelForm";
import { getGradeLevelDetail } from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminEditGradeLevelRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const grade = await getGradeLevelDetail(session.profile.role, id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${grade.name}`}
        description="Update grade level code, description, order, or availability."
      />
      <GradeLevelForm initial={grade} />
    </div>
  );
}
