import { requireRole } from "@/modules/authentication/auth";
import { AdminOverviewPage } from "@/modules/administrator/pages/AdminOverviewPage";
import { parsePageParam } from "@/shared/utils/paginate";

interface Props {
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function AdminOverviewRoute({ searchParams }: Props) {
  const session = await requireRole(["admin"]);
  const { page } = await searchParams;
  return (
    <AdminOverviewPage
      actorRole={session.profile.role}
      page={parsePageParam(page)}
    />
  );
}
