import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { PageHeader } from "@/shared/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { requireRole } from "@/modules/authentication/auth";
import { BOSS_ROUTES } from "@/modules/bosses/routes";
import { getAdminBossCharacters } from "@/modules/bosses/service";

export default async function AdminBossesListRoute() {
  const session = await requireRole(["admin"]);
  const bosses = await getAdminBossCharacters(session.profile.role);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boss Characters"
        description="Configure educational boss guardians, visual effects, and subject associations."
        primaryAction={
          <Button asChild>
            <Link href={BOSS_ROUTES.adminCreate}>Add Boss</Link>
          </Button>
        }
      />

      {bosses.length === 0 ? (
        <EmptyState
          title="No boss characters configured"
          description="Add a subject-themed boss character to enable visual boss assessments."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Boss</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Default HP</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bosses.map((boss) => (
              <TableRow key={boss.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Image
                      src={boss.portrait_asset}
                      alt={boss.name}
                      width={40}
                      height={40}
                      unoptimized
                      style={{ imageRendering: "pixelated" }}
                      className="h-10 w-10 rounded border object-contain"
                    />
                    <div>
                      <p className="font-medium">{boss.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {boss.slug}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {boss.subject?.name ?? "General"}
                </TableCell>
                <TableCell>{boss.default_visual_health} HP</TableCell>
                <TableCell>
                  <Badge variant={boss.is_active ? "default" : "secondary"}>
                    {boss.is_active ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={BOSS_ROUTES.adminDetail(boss.id)}>View</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={BOSS_ROUTES.adminEdit(boss.id)}>Edit</Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
