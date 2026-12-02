import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import { getGradeLevelDetail } from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminGradeLevelDetailRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const grade = await getGradeLevelDetail(session.profile.role, id);

  return (
    <div className="space-y-6">
      <PageHeader
        title={grade.name}
        description={grade.description ?? "No description provided."}
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.gradeLevelEdit(grade.id)}>
              Edit Grade Level
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Grade Level Details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-muted-foreground">Code</p>
            <p className="mt-1 font-mono text-xs">{grade.code}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Sort Order</p>
            <p className="mt-1">{grade.sort_order}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge
              variant={grade.is_active ? "outline" : "destructive"}
              className="mt-1"
            >
              {grade.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
