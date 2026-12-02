import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { AcademicFilterBar } from "@/modules/academic-management/components/AcademicFilterBar";
import { AdminClassesTable } from "@/modules/academic-management/components/AdminClassesTable";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { classroomFilterSchema } from "@/modules/academic-management/schemas";
import {
  getAcademicCatalog,
  getFilteredAdminClassrooms,
} from "@/modules/academic-management/service";

interface Props {
  searchParams: Promise<{
    q?: string;
    status?: string;
    gradeLevelId?: string;
  }>;
}

export default async function AdminClassesRoute({ searchParams }: Props) {
  const session = await requireRole(["admin"]);
  const raw = await searchParams;
  const filters = classroomFilterSchema.parse({
    q: raw.q,
    status: raw.status,
    gradeLevelId: raw.gradeLevelId,
  });

  const [classrooms, catalog] = await Promise.all([
    getFilteredAdminClassrooms(session.profile.role, filters),
    getAcademicCatalog(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classroom Management"
        description="Create classrooms, assign teachers, and associate subjects and grade levels."
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.classCreate}>Create Classroom</Link>
          </Button>
        }
      />
      <AcademicFilterBar
        basePath={ACADEMIC_ROUTES.classes}
        placeholder="Search classrooms or join codes..."
        initialQuery={filters.q}
        initialStatus={filters.status}
        statusOptions={[
          { value: "all", label: "All statuses" },
          { value: "active", label: "Active" },
          { value: "archived", label: "Archived" },
        ]}
        extraFilterName="gradeLevelId"
        extraFilterLabel="Filter by grade level"
        extraFilterValue={filters.gradeLevelId}
        extraFilterOptions={[
          { value: "all", label: "All grade levels" },
          ...catalog.gradeLevels.map((g) => ({ value: g.id, label: g.name })),
        ]}
      />
      <AdminClassesTable classrooms={classrooms} />
    </div>
  );
}
