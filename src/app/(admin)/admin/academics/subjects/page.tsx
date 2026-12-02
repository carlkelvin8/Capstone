import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AcademicFilterBar } from "@/modules/academic-management/components/AcademicFilterBar";
import { SubjectsTable } from "@/modules/academic-management/components/SubjectsTable";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { subjectFilterSchema } from "@/modules/academic-management/schemas";
import {
  getAcademicCatalog,
  getFilteredSubjects,
} from "@/modules/academic-management/service";

interface Props {
  searchParams: Promise<{ q?: string; status?: string; gradeLevelId?: string }>;
}

export default async function AdminSubjectsRoute({ searchParams }: Props) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const filters = subjectFilterSchema.parse({
    q: raw.q,
    status: raw.status,
    gradeLevelId: raw.gradeLevelId,
  });

  const [subjects, catalog] = await Promise.all([
    getFilteredSubjects(session.profile.role, filters),
    getAcademicCatalog(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects"
        description="Create curriculum subjects, associate them with grade levels, and manage availability."
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.subjectCreate}>Add Subject</Link>
          </Button>
        }
      />
      <AcademicFilterBar
        basePath={ACADEMIC_ROUTES.subjects}
        placeholder="Search subjects..."
        initialQuery={filters.q}
        initialStatus={filters.status}
        extraFilterName="gradeLevelId"
        extraFilterLabel="Filter by grade level"
        extraFilterValue={filters.gradeLevelId}
        extraFilterOptions={[
          { value: "all", label: "All grade levels" },
          ...catalog.gradeLevels.map((g) => ({ value: g.id, label: g.name })),
        ]}
      />
      <SubjectsTable subjects={subjects} />
    </div>
  );
}
