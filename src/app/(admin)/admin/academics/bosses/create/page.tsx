import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { BossCharacterForm } from "@/modules/bosses/components/BossCharacterForm";
import { getBossEditorOptions } from "@/modules/bosses/service";

export default async function AdminCreateBossRoute() {
  const session = await requireRole(["admin"]);
  const opts = await getBossEditorOptions(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Boss Character"
        description="Register a reusable 2D boss guardian for subject assessments."
      />
      <BossCharacterForm
        subjects={opts.subjects}
        gameWorlds={opts.gameWorlds}
      />
    </div>
  );
}
