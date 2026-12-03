import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import {
  getAcademicCatalog,
  getFilteredGameWorlds,
} from "@/modules/academic-management/service";
import { UnitForm } from "@/modules/learning-content/components/UnitForm";

export default async function TeacherCreateUnitRoute() {
  const session = await requireRole(["teacher", "admin"]);
  const [catalog, worlds] = await Promise.all([
    getAcademicCatalog(session.profile.role),
    getFilteredGameWorlds(session.profile.role, { status: "active" }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Subject Module"
        description="Create a curriculum unit linked to a grade level, subject, and game world."
      />
      <UnitForm
        gradeLevels={catalog.gradeLevels}
        subjects={catalog.subjects}
        gameWorlds={worlds}
      />
    </div>
  );
}
