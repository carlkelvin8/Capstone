import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { BOSS_ROUTES } from "@/modules/bosses/routes";
import { getAdminBossCharacterDetail } from "@/modules/bosses/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminBossDetailRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const boss = await getAdminBossCharacterDetail(session.profile.role, id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={boss.name}
        description={`Slug: ${boss.slug} · Effect: ${boss.visual_effect_type.replace(/_/g, " ")}`}
        primaryAction={
          <Button asChild>
            <Link href={BOSS_ROUTES.adminEdit(boss.id)}>Edit Boss</Link>
          </Button>
        }
        secondaryMenu={
          <Button asChild variant="outline">
            <Link href={BOSS_ROUTES.adminIndex}>Back to Bosses</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Boss Configuration</CardTitle>
            <Badge variant={boss.is_active ? "default" : "secondary"}>
              {boss.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 sm:flex-row">
          <Image
            src={boss.portrait_asset}
            alt={boss.name}
            width={160}
            height={160}
            unoptimized
            style={{ imageRendering: "pixelated" }}
            className="h-40 w-40 shrink-0 rounded-lg border bg-muted/20 object-contain p-2"
          />
          <div className="space-y-2 text-sm">
            <p>{boss.description}</p>
            <p className="text-xs text-muted-foreground">
              Subject: <strong>{boss.subject?.name ?? "General"}</strong> ·
              World: <strong>{boss.game_map?.title ?? "Unassigned"}</strong>
            </p>
            <p className="text-xs text-muted-foreground">
              Default Visual Health: <strong>{boss.default_visual_health} HP</strong>
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              Sprite: {boss.gameplay_asset}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
