import Link from "next/link";
import { requireRole } from "@/modules/authentication/auth";
import { getTeacherLearningModules, getTeacherLessons } from "@/modules/learning-content/service";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { PageHeader } from "@/shared/ui/page-header";
import { Button } from "@/shared/ui/button";
import { AppError } from "@/shared/errors/app-error";

export default async function AdminLearningContentPage() {
  const session = await requireRole(["admin"]);
  const db = await createSupabaseServerClient();
  const [modules, lessons, subjects, authors] = await Promise.all([
    getTeacherLearningModules(session.userId, "admin"), getTeacherLessons(session.userId, "admin"),
    db.from("subjects").select("id, name").order("name"),
    db.from("profiles").select("id, full_name").in("role", ["teacher", "admin"]),
  ]);
  if (subjects.error || authors.error) throw new AppError("DATABASE_ERROR", "Unable to load learning content catalog.");
  return <div className="space-y-6">
    <PageHeader title="Subject Modules & Lessons" description="Manage all teachers’ modules, publication states, lessons, attachments, and learning activities." primaryAction={<Button asChild><Link href="/teacher/content/units/create">Add Module</Link></Button>} />
    {(subjects.data ?? []).map(subject => <section key={subject.id} className="space-y-3">
      <h2 className="text-xl font-semibold">{subject.name}</h2>
      {!modules.some(m => m.subject_id === subject.id) ? <p className="text-sm text-muted-foreground">No modules for this subject yet.</p> : null}
      {modules.filter(m => m.subject_id === subject.id).map(module => <div key={module.id} className="rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{module.title}</h3><p className="mt-1 text-sm text-muted-foreground">{authors.data?.find(a => a.id === module.author_id)?.full_name ?? "Teacher"} · {module.status} · {lessons.filter(l => l.module_id === module.id).length} lessons</p></div>
          <Button asChild variant="outline" size="sm"><Link href={`/teacher/content/units/${module.id}`}>Manage module</Link></Button></div>
        <p className="mt-3 text-sm text-muted-foreground">{module.summary}</p>
      </div>)}
    </section>)}
  </div>;
}
