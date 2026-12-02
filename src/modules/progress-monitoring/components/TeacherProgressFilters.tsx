import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { TeacherFilterOptions } from "../types";

interface TeacherProgressFiltersProps {
  actionPath: string;
  filters: TeacherFilterOptions & {
    assessments?: Array<{ id: string; title: string }>;
  };
  current: {
    gradeLevelId?: string;
    subjectId?: string;
    classroomId?: string;
    assessmentId?: string;
    q?: string;
  };
  showAssessmentFilter?: boolean;
}

export function TeacherProgressFilters({
  actionPath,
  filters,
  current,
  showAssessmentFilter = false,
}: TeacherProgressFiltersProps) {
  return (
    <form
      action={actionPath}
      method="get"
      className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3 text-sm"
    >
      <div className="min-w-[150px] flex-1 space-y-1">
        <label htmlFor="gradeLevelId" className="text-xs font-medium text-muted-foreground">
          Grade Level
        </label>
        <select
          id="gradeLevelId"
          name="gradeLevelId"
          defaultValue={current.gradeLevelId ?? ""}
          className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
        >
          <option value="">All grades</option>
          {filters.gradeLevels.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-[150px] flex-1 space-y-1">
        <label htmlFor="subjectId" className="text-xs font-medium text-muted-foreground">
          Subject
        </label>
        <select
          id="subjectId"
          name="subjectId"
          defaultValue={current.subjectId ?? ""}
          className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
        >
          <option value="">All subjects</option>
          {filters.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-[160px] flex-1 space-y-1">
        <label htmlFor="classroomId" className="text-xs font-medium text-muted-foreground">
          Classroom
        </label>
        <select
          id="classroomId"
          name="classroomId"
          defaultValue={current.classroomId ?? ""}
          className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
        >
          <option value="">All classrooms</option>
          {filters.classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {showAssessmentFilter && filters.assessments ? (
        <div className="min-w-[160px] flex-1 space-y-1">
          <label htmlFor="assessmentId" className="text-xs font-medium text-muted-foreground">
            Assessment
          </label>
          <select
            id="assessmentId"
            name="assessmentId"
            defaultValue={current.assessmentId ?? ""}
            className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">All assessments</option>
            {filters.assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="min-w-[180px] flex-1 space-y-1">
        <label htmlFor="q" className="text-xs font-medium text-muted-foreground">
          Student
        </label>
        <Input
          id="q"
          name="q"
          defaultValue={current.q ?? ""}
          placeholder="Search student name..."
          className="h-9 text-xs"
        />
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" size="sm">
          Apply
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={actionPath}>Reset</Link>
        </Button>
      </div>
    </form>
  );
}
