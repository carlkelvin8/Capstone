import { requireRole } from "@/modules/authentication/auth";
import { SchoolUpdateForm } from "@/modules/classroom-management/components/SchoolUpdateForm";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { PageHeader } from "@/shared/ui/page-header";
import type { ClassUpdate } from "@/modules/classroom-management/school-tools";
export default async function SchoolAnnouncementsPage() { await requireRole(["admin"]); const db = await createSupabaseServerClient(); const entries = await db.from("class_updates").select("*").is("classroom_id", null).order("created_at", { ascending: false }); if (entries.error)
    throw new Error("Apply school-tools migrations to enable announcements."); return <div className="space-y-6"><PageHeader title="School Announcements & XP Events" description="Broadcast to teachers and students, or schedule a 2x XP weekend. Bonuses apply to new verified learning rewards only."/><SchoolUpdateForm entries={(entries.data ?? []) as ClassUpdate[]}/></div>; }
