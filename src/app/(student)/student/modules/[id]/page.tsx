import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/modules/authentication/auth";
import { getStudentModuleDetail } from "@/modules/learning-content/student-modules";
import { AppError } from "@/shared/errors/app-error";
import { PageHeader } from "@/shared/ui/page-header";

export default async function StudentModulePage({params}: {params: Promise<{id: string}>}) {
  const session = await requireRole(["student"]);
  const {id} = await params;
  const detail = await getStudentModuleDetail(session.userId, id).catch(error => { if (error instanceof AppError && error.code === "NOT_FOUND") notFound(); throw error; });
  return <div className="space-y-6">
    <Link href="/student/modules" className="text-sm underline">← All subject modules</Link>
    <PageHeader title={detail.module.title} description={detail.module.summary} />
    <section className="rounded-lg border bg-card p-5"><h2 className="text-lg font-semibold">Learning objectives</h2><ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{detail.module.objectives.map((objective, index) => <li key={index}>{objective}</li>)}</ul></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">Lessons and learning activities</h2>
      {!detail.lessons.length ? <p className="text-sm text-muted-foreground">Your teacher is preparing the lessons for this module.</p> : null}
      {detail.lessons.map(lesson => <Link key={lesson.id} href={`/student/lessons/${lesson.id}`} className="flex items-center justify-between gap-4 rounded-lg border bg-card p-5 hover:border-primary"><div><h3 className="font-semibold">{lesson.order_index}. {lesson.title}</h3><p className="mt-1 text-sm text-muted-foreground">{lesson.estimated_minutes} min · Materials and activities</p></div><span aria-hidden="true">→</span></Link>)}
    </section>
  </div>;
}
