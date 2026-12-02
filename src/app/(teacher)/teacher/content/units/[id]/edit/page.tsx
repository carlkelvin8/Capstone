import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import {
  getAcademicCatalog,
  getFilteredGameWorlds,
} from "@/modules/academic-management/service";
import { UnitForm } from "@/modules/learning-content/components/UnitForm";
import { getAuthorizedUnitDetail } from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherEditUnitRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const [unit, catalog, worlds] = await Promise.all([
    getAuthorizedUnitDetail(session.userId, session.profile.role, id),
    getAcademicCatalog(session.profile.role),
    getFilteredGameWorlds(session.profile.role, { status: "active" }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${unit.title}`}
        description="Update learning objectives, summary, and publication state."
      />
      <UnitForm
        initial={unit}
        gradeLevels={catalog.gradeLevels}
        subjects={catalog.subjects}
        gameWorlds={worlds}
      />
    </div>
  );
}
