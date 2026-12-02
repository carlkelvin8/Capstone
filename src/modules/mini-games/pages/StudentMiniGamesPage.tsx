import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getAvailableMiniGames } from "../service";
import { MiniGamesTable } from "../components/MiniGamesTable";

interface StudentMiniGamesPageProps {
  actorRole: UserRole;
}

export async function StudentMiniGamesPage({
  actorRole,
}: StudentMiniGamesPageProps) {
  const miniGames = await getAvailableMiniGames(actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Mini-Games"
        description="Practice core concepts through interactive matching, sorting, and sequencing challenges."
      />
      <MiniGamesTable miniGames={miniGames} />
    </div>
  );
}
