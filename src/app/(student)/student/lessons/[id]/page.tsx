import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/modules/authentication/auth";
import { getStudentLessonDetail } from "@/modules/learning-content/student-modules";
import { LessonMaterials } from "@/modules/learning-content/components/LessonMaterials";
import { AppError } from "@/shared/errors/app-error";
import { PageHeader } from "@/shared/ui/page-header";

export default async function StudentLessonPage({params}: {params: Promise<{id: string}>}) {
  const session = await requireRole(["student"]);
  const {id} = await params;
  const {lesson, module, activities} = await getStudentLessonDetail(session.userId, id).catch(error => { if (error instanceof AppError && error.code === "NOT_FOUND") notFound(); throw error; });
  return <div className="mx-auto max-w-4xl space-y-6">
    <Link href={`/student/modules/${module.id}`} className="text-sm underline">← {module.title}</Link>
    <PageHeader title={lesson.title} description={`${lesson.estimated_minutes} min · ${module.title}`} />
    {lesson.instructions ? <section className="rounded-lg border bg-card p-5"><h2 className="font-semibold">Learning activity instructions</h2><p className="mt-2 whitespace-pre-wrap text-sm">{lesson.instructions}</p></section> : null}
    <article className="whitespace-pre-wrap rounded-lg border bg-card p-5 text-sm leading-relaxed">{lesson.body_markdown}</article>
    <LessonMaterials urls={lesson.resource_urls ?? []} imageUrl={lesson.image_url} />
    <section className="space-y-3"><h2 className="text-lg font-semibold">Practice activities</h2>
      {activities.length ? activities.map(activity => <Link key={activity.id} href={`/student/mini-games/${activity.id}`} className="block space-y-1 rounded-lg border bg-card p-4 hover:border-primary"><h3 className="font-semibold">{activity.title}</h3><p className="text-sm text-muted-foreground">{activity.instructions}</p><span className="inline-block pt-2 text-sm underline">Start activity →</span></Link>) : <p className="text-sm text-muted-foreground">Follow the instructions and materials above. Your teacher can add interactive practice activities here.</p>}
    </section>
  </div>;
}
