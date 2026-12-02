import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { getGameWorldDetail } from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminWorldDetailRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const world = await getGameWorldDetail(session.profile.role, id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={world.title}
        description={world.description ?? "No description provided."}
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.worldEdit(world.id)}>
              Edit Game World
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>World Configuration</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground">Slug</p>
            <p className="mt-1 font-mono text-xs">{world.slug}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge
              variant={world.is_active ? "outline" : "destructive"}
              className="mt-1"
            >
              {world.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Map Template</p>
            <p className="mt-1">{world.map_template}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Tiled Map Path</p>
            <p className="mt-1 font-mono text-xs">{world.tiled_map_path}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Spawn Coordinates</p>
            <p className="mt-1 font-mono text-xs">
              ({world.spawn_x}, {world.spawn_y})
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">World Assets JSON</p>
            <pre className="mt-1 overflow-auto rounded border bg-muted/30 p-2 font-mono text-xs">
              {JSON.stringify(world.assets_json, null, 2)}
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
