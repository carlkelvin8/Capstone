import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { getFilteredGameWorlds } from "@/modules/academic-management/service";
import { QuestCmsForm } from "@/modules/learning-content/components/QuestCmsForm";
import {
  getTeacherAssessmentsCms,
  getTeacherLearningModules,
  getTeacherLessons,
  getTeacherMiniGamesCms,
  getTeacherQuestsCms,
} from "@/modules/learning-content/service";

export default async function TeacherCreateQuestRoute() {
  const session = await requireRole(["teacher", "admin"]);
  const [units, worlds, lessons, quests, miniGames, assessments] =
    await Promise.all([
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
        title="Add Quest"
        description="Configure quest dialogue, prerequisites, linked activities, and XP rewards."
      />
      <QuestCmsForm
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
