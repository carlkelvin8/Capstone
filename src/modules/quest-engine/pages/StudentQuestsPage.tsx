import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getStudentQuests } from "../service";
import { QuestTable } from "../components/QuestTable";

interface StudentQuestsPageProps {
  actorRole: UserRole;
}

export async function StudentQuestsPage({ actorRole }: StudentQuestsPageProps) {
  const quests = await getStudentQuests(actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assigned Quests"
        description="Complete learning objectives in the 2D world to earn XP and unlock badges."
      />
      <QuestTable
        quests={quests}
        emptyTitle="No published quests available"
        emptyDescription="Quests published by your teachers will appear here once Supabase is configured."
      />
    </div>
  );
}
