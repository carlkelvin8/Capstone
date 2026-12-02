import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { getFilteredGameWorlds } from "@/modules/academic-management/service";
import { QuestCmsForm } from "@/modules/learning-content/components/QuestCmsForm";
import {
  getAuthorizedQuestDetail,
  getTeacherAssessmentsCms,
  getTeacherLearningModules,
  getTeacherLessons,
  getTeacherMiniGamesCms,
  getTeacherQuestsCms,
} from "@/modules/learning-content/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function TeacherEditQuestRoute({ params }: Props) {
  const session = await requireRole(["teacher", "admin"]);
  const { id } = await params;
  const [quest, units, worlds, lessons, quests, miniGames, assessments] =
    await Promise.all([
      getAuthorizedQuestDetail(session.userId, session.profile.role, id),
      getTeacherLearningModules(session.userId, session.profile.role),
      getFilteredGameWorlds(session.profile.role, { status: "active" }),
      getTeacherLessons(session.userId, session.profile.role),
      getTeacherQuestsCms(session.userId, session.profile.role),
      getTeacherMiniGamesCms(session.userId, session.profile.role),
      getTeacherAssessmentsCms(session.userId, session.profile.role),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${quest.title}`}
        description="Update quest objectives, NPC dialogue, linked activities, and publication state."
      />
      <QuestCmsForm
        initial={quest}
        units={units}
        gameWorlds={worlds}
        lessons={lessons}
        quests={quests}
        miniGames={miniGames}
        assessments={assessments}
      />
    </div>
  );
}
