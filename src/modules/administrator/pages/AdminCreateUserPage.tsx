import { PageHeader } from "@/shared/ui/page-header";
import { CreateUserForm } from "../components/CreateUserForm";

export function AdminCreateUserPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Add User"
        description="Invite and provision a new administrator, teacher, or student account."
      />
      <CreateUserForm />
    </div>
  );
}
