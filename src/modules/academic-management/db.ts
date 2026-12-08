import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { ClassroomRow, ProfileRow, UserRole } from "@/shared/supabase/types";
import type {
  ClassroomFilterInput,
  GradeLevelFilterInput,
  SubjectFilterInput,
  WorldFilterInput,
} from "./schemas";

export interface SchoolYearRecord {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  is_current: boolean;
}

export interface GradeLevelRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface SubjectRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  grade_level_ids?: string[];
}

export interface GameWorldRecord {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  map_template: string;
  tiled_map_path: string;
  assets_json: Record<string, unknown>;
  spawn_x: number;
  spawn_y: number;
  is_active: boolean;
}

export interface ClassroomDetailRecord extends ClassroomRow {
  teacher?: { id: string; full_name: string; email: string } | null;
  grade_level?: { id: string; code: string; name: string } | null;
  subject?: { id: string; code: string; name: string } | null;
  school_year?: { id: string; label: string } | null;
}

export async function listAcademicCatalog() {
  const supabase = await createSupabaseServerClient();

  const [yearsRes, gradesRes, subjectsRes] = await Promise.all([
    supabase
      .from("school_years")
      .select("id, label, starts_on, ends_on, is_current")
      .order("starts_on", { ascending: false }),
    supabase
      .from("grade_levels")
      .select("id, code, name, description, sort_order, is_active")
      .order("sort_order", { ascending: true }),
    supabase
      .from("subjects")
      .select("id, code, name, description, is_active")
      .order("name", { ascending: true }),
  ]);

  if (yearsRes.error || gradesRes.error || subjectsRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load academic catalog.");
  }

  return {
    schoolYears: (yearsRes.data ?? []) as SchoolYearRecord[],
    gradeLevels: (gradesRes.data ?? []) as GradeLevelRecord[],
    subjects: (subjectsRes.data ?? []) as SubjectRecord[],
  };
}

export async function queryGradeLevels(
  filters: GradeLevelFilterInput
): Promise<GradeLevelRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("grade_levels")
    .select("id, code, name, description, sort_order, is_active")
    .order("sort_order", { ascending: true });

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`code.ilike.%${escaped}%,name.ilike.%${escaped}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("is_active", filters.status === "active");
  }

  const { data, error } = await query.limit(100);
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load grade levels.");
  }
  return (data ?? []) as GradeLevelRecord[];
}

export async function fetchGradeLevelById(
  id: string
): Promise<GradeLevelRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("grade_levels")
    .select("id, code, name, description, sort_order, is_active")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load grade level.");
  }
  return data as GradeLevelRecord | null;
}

export async function querySubjects(
  filters: SubjectFilterInput
): Promise<SubjectRecord[]> {
  const supabase = await createSupabaseServerClient();

  let filteredSubjectIds: string[] | null = null;
  if (filters.gradeLevelId && filters.gradeLevelId !== "all") {
    const { data: gradeLinks, error: gradeLinksErr } = await supabase
      .from("subject_grade_levels")
      .select("subject_id")
      .eq("grade_level_id", filters.gradeLevelId);
    if (gradeLinksErr) {
      throw new AppError("DATABASE_ERROR", "Failed to load subjects.");
    }
    filteredSubjectIds = (gradeLinks ?? []).map((r) => r.subject_id);
    if (filteredSubjectIds.length === 0) {
      return [];
    }
  }

  let query = supabase
    .from("subjects")
    .select("id, code, name, description, is_active")
    .order("name", { ascending: true });

  if (filteredSubjectIds) {
    query = query.in("id", filteredSubjectIds);
  }
  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`code.ilike.%${escaped}%,name.ilike.%${escaped}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("is_active", filters.status === "active");
  }

  const subjectsRes = await query.limit(100);
  if (subjectsRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load subjects.");
  }

  const subjectRows = (subjectsRes.data ?? []) as SubjectRecord[];
  if (subjectRows.length === 0) {
    return [];
  }

  const linksRes = await supabase
    .from("subject_grade_levels")
    .select("subject_id, grade_level_id")
    .in("subject_id", subjectRows.map((s) => s.id));

  if (linksRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load subjects.");
  }

  const mapBySubject = new Map<string, string[]>();
  for (const link of linksRes.data ?? []) {
    const arr = mapBySubject.get(link.subject_id) ?? [];
    arr.push(link.grade_level_id);
    mapBySubject.set(link.subject_id, arr);
  }

  return subjectRows.map((s) => ({
    ...s,
    grade_level_ids: mapBySubject.get(s.id) ?? [],
  }));
}

export async function fetchSubjectById(
  id: string
): Promise<SubjectRecord | null> {
  const supabase = await createSupabaseServerClient();
  const [subjectRes, linksRes] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, code, name, description, is_active")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("subject_grade_levels")
      .select("grade_level_id")
      .eq("subject_id", id),
  ]);

  if (subjectRes.error || linksRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load subject.");
  }
  if (!subjectRes.data) return null;

  return {
    ...(subjectRes.data as SubjectRecord),
    grade_level_ids: (linksRes.data ?? []).map((r) => r.grade_level_id),
  };
}

export async function queryAdminClassrooms(
  filters: ClassroomFilterInput
): Promise<ClassroomDetailRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("classrooms")
    .select(
      "id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, created_at, updated_at, teacher:profiles!classrooms_teacher_id_fkey(id, full_name, email), grade_level:grade_levels(id, code, name), subject:subjects(id, code, name), school_year:school_years(id, label)"
    )
    .order("created_at", { ascending: false });

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`name.ilike.%${escaped}%,join_code.ilike.%${escaped}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("is_archived", filters.status === "archived");
  }
  if (filters.gradeLevelId && filters.gradeLevelId !== "all") {
    query = query.eq("grade_level_id", filters.gradeLevelId);
  }
  if (filters.subjectId && filters.subjectId !== "all") {
    query = query.eq("subject_id", filters.subjectId);
  }

  const { data, error } = await query.limit(100);
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load classrooms.");
  }
  return (data ?? []) as unknown as ClassroomDetailRecord[];
}

export async function fetchAdminClassroomById(id: string): Promise<{
  classroom: ClassroomDetailRecord | null;
  enrolledStudents: ProfileRow[];
}> {
  const supabase = await createSupabaseServerClient();
  const [classRes, enrollRes] = await Promise.all([
    supabase
      .from("classrooms")
      .select(
        "id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, created_at, updated_at, teacher:profiles!classrooms_teacher_id_fkey(id, full_name, email), grade_level:grade_levels(id, code, name), subject:subjects(id, code, name), school_year:school_years(id, label)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("classroom_enrollments")
      .select(
        "student:profiles!classroom_enrollments_student_id_fkey(id, email, full_name, role, avatar_url, is_active, created_at, updated_at)"
      )
      .eq("classroom_id", id),
  ]);

  if (classRes.error || enrollRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load classroom details.");
  }

  const enrolledStudents = (enrollRes.data ?? [])
    .map((row) => (row as unknown as { student: ProfileRow | null }).student)
    .filter((s): s is ProfileRow => Boolean(s));

  return {
    classroom: classRes.data as unknown as ClassroomDetailRecord | null,
    enrolledStudents,
  };
}

export async function queryGameWorlds(
  filters: WorldFilterInput
): Promise<GameWorldRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("game_maps")
    .select(
      "id, slug, title, description, subject_id, map_template, tiled_map_path, assets_json, spawn_x, spawn_y, is_active"
    )
    .order("title", { ascending: true });

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`title.ilike.%${escaped}%,slug.ilike.%${escaped}%`);
  }
  if (filters.status !== "all") {
    query = query.eq("is_active", filters.status === "active");
  }
  if (filters.subjectId && filters.subjectId !== "all") {
    query = query.eq("subject_id", filters.subjectId);
  }

  const { data, error } = await query.limit(100);
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load game worlds.");
  }
  return (data ?? []) as GameWorldRecord[];
}

export async function fetchGameWorldById(
  id: string
): Promise<GameWorldRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("game_maps")
    .select(
      "id, slug, title, description, subject_id, map_template, tiled_map_path, assets_json, spawn_x, spawn_y, is_active"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load game world.");
  }
  return data as GameWorldRecord | null;
}

export async function listProfilesByRole(role: UserRole): Promise<ProfileRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, created_at, updated_at"
    )
    .eq("role", role)
    .eq("is_active", true)
    .order("full_name", { ascending: true })
    .limit(250);

  if (error) {
    throw new AppError("DATABASE_ERROR", `Failed to load ${role} profiles.`);
  }
  return (data ?? []) as ProfileRow[];
}

// Dependency protection checks
export async function countAcademicDependencies(
  resourceType: "grade_level" | "subject" | "classroom" | "world",
  id: string
): Promise<number> {
  const supabase = await createSupabaseServerClient();

  if (resourceType === "grade_level") {
    const [c, m] = await Promise.all([
      supabase
        .from("classrooms")
        .select("id", { count: "exact", head: true })
        .eq("grade_level_id", id),
      supabase
        .from("learning_modules")
        .select("id", { count: "exact", head: true })
        .eq("grade_level_id", id),
    ]);
    if (c.error || m.error) {
      throw new AppError("DATABASE_ERROR", "Failed to verify grade level dependencies.");
    }
    return (c.count ?? 0) + (m.count ?? 0);
  }

  if (resourceType === "subject") {
    const [c, m, w] = await Promise.all([
      supabase
        .from("classrooms")
        .select("id", { count: "exact", head: true })
        .eq("subject_id", id),
      supabase
        .from("learning_modules")
        .select("id", { count: "exact", head: true })
        .eq("subject_id", id),
      supabase
        .from("game_maps")
        .select("id", { count: "exact", head: true })
        .eq("subject_id", id),
    ]);
    if (c.error || m.error || w.error) {
      throw new AppError("DATABASE_ERROR", "Failed to verify subject dependencies.");
    }
    return (c.count ?? 0) + (m.count ?? 0) + (w.count ?? 0);
  }

  if (resourceType === "classroom") {
    const [e, q, a] = await Promise.all([
      supabase
        .from("classroom_enrollments")
        .select("id", { count: "exact", head: true })
        .eq("classroom_id", id),
      supabase
        .from("quests")
        .select("id", { count: "exact", head: true })
        .eq("classroom_id", id),
      supabase
        .from("assessments")
        .select("id", { count: "exact", head: true })
        .eq("classroom_id", id),
    ]);
    if (e.error || q.error || a.error) {
      throw new AppError("DATABASE_ERROR", "Failed to verify classroom dependencies.");
    }
    return (e.count ?? 0) + (q.count ?? 0) + (a.count ?? 0);
  }

  const { count, error } = await supabase
    .from("quests")
    .select("id", { count: "exact", head: true })
    .eq("game_map_id", id);
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to verify game world dependencies.");
  }
  return count ?? 0;
}

export async function getAdminDbClient() {
  return createSupabaseAdminClient();
}
