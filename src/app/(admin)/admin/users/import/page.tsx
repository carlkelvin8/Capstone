import { requireRole } from "@/modules/authentication/auth";
import { UserCsvImport } from "@/modules/administrator/components/UserCsvImport";
import { PageHeader } from "@/shared/ui/page-header";
export default async function ImportUsersPage() { await requireRole(["admin"]); return <div className="space-y-6"><PageHeader title="Bulk CSV User Import" description="Validate accounts and class codes, then create accounts and enroll students."/><UserCsvImport /></div>; }
