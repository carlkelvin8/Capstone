import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getAcademicCatalog } from "../service";
import { AcademicStructureTable } from "../components/AcademicStructureTable";

interface AcademicManagementPageProps {
  actorRole: UserRole;
}

export async function AcademicManagementPage({
  actorRole,
}: AcademicManagementPageProps) {
  const catalog = await getAcademicCatalog(actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Management"
        description="Manage school years, K–12 grade levels, and curriculum subjects."
      />
      <AcademicStructureTable
        schoolYears={catalog.schoolYears}
        gradeLevels={catalog.gradeLevels}
        subjects={catalog.subjects}
      />
    </div>
  );
}
