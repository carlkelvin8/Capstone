import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { GameWorldForm } from "@/modules/academic-management/components/GameWorldForm";
import {
  getAcademicCatalog,
  getGameWorldDetail,
} from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminEditWorldRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const [world, catalog] = await Promise.all([
    getGameWorldDetail(session.profile.role, id),
    getAcademicCatalog(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${world.title}`}
        description="Update world name, subject association, map template, assets, and availability."
      />
      <GameWorldForm initial={world} subjects={catalog.subjects} />
    </div>
  );
}
