import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { GameWorldForm } from "@/modules/academic-management/components/GameWorldForm";
import { getAcademicCatalog } from "@/modules/academic-management/service";

export default async function AdminCreateWorldRoute() {
  const session = await requireRole(["admin"]);
  const catalog = await getAcademicCatalog(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Game World"
        description="Configure a new 2D Tiled map world, template, and assets."
      />
      <GameWorldForm subjects={catalog.subjects} />
    </div>
  );
}
