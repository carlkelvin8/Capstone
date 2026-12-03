import { requireRole } from "@/modules/authentication/auth";
import { getAuthorizedTeacherClassroom } from "@/modules/classroom-management/service";
import { listClassUpdates, goalProgress } from "@/modules/classroom-management/school-tools";
import { SchoolUpdateForm } from "@/modules/classroom-management/components/SchoolUpdateForm";
import { ClassroomSubNav } from "@/modules/classroom-management/components/ClassroomSubNav";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { PageHeader } from "@/shared/ui/page-header";
export default async function AnnouncementsPage({ params }: {
    params: Promise<{
        id: string;
    }>;
}) {
    const session = await requireRole(["teacher", "admin"]);
    const { id } = await params;
    const classroom = await getAuthorizedTeacherClassroom(session.userId, session.profile.role, id);
    const db = await createSupabaseServerClient();
    let q = db.from("quests").select("id,title").eq("status", "published");
    let a = db.from("assessments").select("id,title").eq("status", "published");
    if (session.profile.role !== "admin") {
        q = q.eq("created_by", session.userId);
        a = a.eq("created_by", session.userId);
    }
    const [entries, quests, assessments] = await Promise.all([listClassUpdates(session.userId, session.profile.role, id), q, a]);
    if (quests.error || assessments.error)
        throw new Error("Unable to load published content.");
    const goals = entries.filter(e => e.kind === "goal");
    const progress = await Promise.all(goals.map(goalProgress));
    return <div className="space-y-6"><PageHeader title={`${classroom.name}: Announcements & Schedule`} description="Post class updates, set mission dates, and track weekly co-op XP goals."/><ClassroomSubNav classroomId={id}/>{goals.map((g, i) => <p key={g.id} className="rounded border p-3">{g.title}: {progress[i]} / {g.amount} XP</p>)}<SchoolUpdateForm classroomId={id} entries={entries} quests={quests.data ?? []} assessments={assessments.data ?? []}/></div>;
}
