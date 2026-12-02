import { PageHeader } from "@/shared/ui/page-header";
import type { UserRole } from "@/shared/supabase/types";
import { getTeacherQuests } from "../service";
import { QuestTable } from "../components/QuestTable";

interface TeacherQuestsPageProps {
  teacherId: string;
  actorRole: UserRole;
}

export async function TeacherQuestsPage({
  teacherId,
  actorRole,
}: TeacherQuestsPageProps) {
  const quests = await getTeacherQuests(teacherId, actorRole);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quest Engine"
        description="Design quest chains, map objectives, and XP rewards for your classrooms."
      />
      <QuestTable
        quests={quests}
        emptyTitle="No quests authored"
        emptyDescription="Quests you author and publish will appear here once Supabase is configured."
      />
    </div>
  );
}
