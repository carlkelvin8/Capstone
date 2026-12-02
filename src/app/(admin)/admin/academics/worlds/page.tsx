import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AcademicFilterBar } from "@/modules/academic-management/components/AcademicFilterBar";
import { GameWorldsTable } from "@/modules/academic-management/components/GameWorldsTable";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { worldFilterSchema } from "@/modules/academic-management/schemas";
import {
  getAcademicCatalog,
  getFilteredGameWorlds,
} from "@/modules/academic-management/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string; subjectId?: string }>;
}

export default async function AdminWorldsRoute({ searchParams }: Props) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const filters = worldFilterSchema.parse({
    q: raw.q,
    status: raw.status,
    subjectId: raw.subjectId,
  });

  const [worlds, catalog] = await Promise.all([
    getFilteredGameWorlds(session.profile.role, filters),
    getAcademicCatalog(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Game World Management"
        description="Configure 2D worlds, associated subjects, map templates, assets, and availability."
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.worldCreate}>Add Game World</Link>
          </Button>
        }
      />
      <AcademicFilterBar
        basePath={ACADEMIC_ROUTES.worlds}
        placeholder="Search worlds..."
        initialQuery={filters.q}
        initialStatus={filters.status}
        extraFilterName="subjectId"
        extraFilterLabel="Filter by subject"
        extraFilterValue={filters.subjectId}
        extraFilterOptions={[
          { value: "all", label: "All subjects" },
          ...catalog.subjects.map((s) => ({ value: s.id, label: s.name })),
        ]}
      />
      <GameWorldsTable worlds={worlds} />
    </div>
  );
}
