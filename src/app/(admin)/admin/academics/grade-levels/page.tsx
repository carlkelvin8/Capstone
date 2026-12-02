import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AcademicFilterBar } from "@/modules/academic-management/components/AcademicFilterBar";
import { GradeLevelsTable } from "@/modules/academic-management/components/GradeLevelsTable";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { gradeLevelFilterSchema } from "@/modules/academic-management/schemas";
import { getFilteredGradeLevels } from "@/modules/academic-management/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function AdminGradeLevelsRoute({ searchParams }: Props) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const filters = gradeLevelFilterSchema.parse({
    q: raw.q,
    status: raw.status,
  });
  const gradeLevels = await getFilteredGradeLevels(session.profile.role, filters);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grade Levels"
        description="Configure supported K–12 grade levels, descriptions, and availability."
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.gradeLevelCreate}>Add Grade Level</Link>
          </Button>
        }
      />
      <AcademicFilterBar
        basePath={ACADEMIC_ROUTES.gradeLevels}
        placeholder="Search grade levels..."
        initialQuery={filters.q}
        initialStatus={filters.status}
      />
      <GradeLevelsTable gradeLevels={gradeLevels} />
    </div>
  );
}
