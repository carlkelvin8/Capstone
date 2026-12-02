import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { GradeLevelForm } from "@/modules/academic-management/components/GradeLevelForm";

export default async function AdminCreateGradeLevelRoute() {
  await requireRole(["admin"]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Add Grade Level"
        description="Configure a new K–12 grade level."
      />
      <GradeLevelForm />
    </div>
  );
}
