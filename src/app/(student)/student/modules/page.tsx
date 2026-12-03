import Link from "next/link";
import { requireRole } from "@/modules/authentication/auth";
import { getStudentModuleCatalog } from "@/modules/learning-content/student-modules";
import { PageHeader } from "@/shared/ui/page-header";

export default async function StudentModulesPage() {
  const session = await requireRole(["student"]);
  const {modules, subjects} = await getStudentModuleCatalog(session.userId);
  return <div className="space-y-6">
    <PageHeader title="My Learning Modules" description="Study your subject lessons, review learning materials, and practice activities at your own pace." />
    {!modules.length ? <p className="rounded-lg border p-6 text-muted-foreground">No published modules yet for your enrolled subjects. Your teacher will publish them here.</p> : null}
    {subjects.map(subject => <section key={subject.id} className="space-y-3">
      <h2 className="text-xl font-semibold">{subject.name}</h2>
      {!modules.some(module => module.subject_id === subject.id) ? <p className="text-sm text-muted-foreground">Your teacher has not published modules for this subject yet.</p> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{modules.filter(m => m.subject_id === subject.id).map(module => <Link key={module.id} href={`/student/modules/${module.id}`} className="block space-y-2 rounded-lg border bg-card p-5 hover:border-primary focus-visible:ring-2">
        <h3 className="text-lg font-semibold">{module.title}</h3><p className="text-sm text-muted-foreground">{module.summary}</p><span className="inline-block pt-2 text-sm font-medium">Open module →</span>
      </Link>)}</div>
    </section>)}
  </div>;
}
