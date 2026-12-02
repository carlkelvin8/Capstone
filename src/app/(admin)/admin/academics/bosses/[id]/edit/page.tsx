import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { BossCharacterForm } from "@/modules/bosses/components/BossCharacterForm";
import {
  getAdminBossCharacterDetail,
  getBossEditorOptions,
} from "@/modules/bosses/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminEditBossRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;

  const [boss, opts] = await Promise.all([
    getAdminBossCharacterDetail(session.profile.role, id),
    getBossEditorOptions(session.profile.role),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit ${boss.name}`}
        description="Update subject assignment, artwork assets, visual effects, and availability."
      />
      <BossCharacterForm
        initial={boss}
        subjects={opts.subjects}
        gameWorlds={opts.gameWorlds}
      />
    </div>
  );
}
