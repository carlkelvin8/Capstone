import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { PageHeader } from "@/shared/ui/page-header";
import { requireRole } from "@/modules/authentication/auth";
import { ACADEMIC_ROUTES } from "@/modules/academic-management/routes";
import {
  getAcademicCatalog,
  getSubjectDetail,
} from "@/modules/academic-management/service";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminSubjectDetailRoute({ params }: Props) {
  const session = await requireRole(["admin"]);
  const { id } = await params;
  const [subject, catalog] = await Promise.all([
    getSubjectDetail(session.profile.role, id),
    getAcademicCatalog(session.profile.role),
  ]);

  const linkedGrades = catalog.gradeLevels.filter((g) =>
    subject.grade_level_ids?.includes(g.id)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={subject.name}
        description={subject.description ?? "No description provided."}
        primaryAction={
          <Button asChild>
            <Link href={ACADEMIC_ROUTES.subjectEdit(subject.id)}>
              Edit Subject
            </Link>
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Subject Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Code</p>
              <p className="mt-1 font-mono text-xs">{subject.code}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Status</p>
              <Badge
                variant={subject.is_active ? "outline" : "destructive"}
                className="mt-1"
              >
                {subject.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>
          </div>
          <div>
            <p className="text-muted-foreground">Associated Grade Levels</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {linkedGrades.length === 0 ? (
                <span className="text-muted-foreground">None linked</span>
              ) : (
                linkedGrades.map((g) => (
                  <Badge key={g.id} variant="secondary">
                    {g.name}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
