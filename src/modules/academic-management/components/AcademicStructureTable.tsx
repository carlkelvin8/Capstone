import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Badge } from "@/shared/ui/badge";
import { EmptyState } from "@/shared/ui/empty-state";
import type { GradeLevelRecord, SchoolYearRecord, SubjectRecord } from "../db";

interface AcademicStructureTableProps {
  schoolYears: SchoolYearRecord[];
  gradeLevels: GradeLevelRecord[];
  subjects: SubjectRecord[];
}

export function AcademicStructureTable({
  schoolYears,
  gradeLevels,
  subjects,
}: AcademicStructureTableProps) {
  if (
    schoolYears.length === 0 &&
    gradeLevels.length === 0 &&
    subjects.length === 0
  ) {
    return (
      <EmptyState
        title="No academic records configured"
        description="School years, K-12 grade levels, and subjects will appear here once configured in Supabase."
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="text-base font-semibold">School Years</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Label</TableHead>
              <TableHead>Starts</TableHead>
              <TableHead>Ends</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {schoolYears.map((year) => (
              <TableRow key={year.id}>
                <TableCell className="font-medium">{year.label}</TableCell>
                <TableCell>{year.starts_on}</TableCell>
                <TableCell>{year.ends_on}</TableCell>
                <TableCell>
                  <Badge variant={year.is_current ? "default" : "outline"}>
                    {year.is_current ? "Current" : "Inactive"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Grade Levels ({gradeLevels.length})</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Order</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gradeLevels.map((grade) => (
              <TableRow key={grade.id}>
                <TableCell className="font-mono text-xs">{grade.code}</TableCell>
                <TableCell className="font-medium">{grade.name}</TableCell>
                <TableCell>{grade.sort_order}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Subjects ({subjects.length})</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subjects.map((subject) => (
              <TableRow key={subject.id}>
                <TableCell className="font-mono text-xs">{subject.code}</TableCell>
                <TableCell className="font-medium">{subject.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {subject.description ?? "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
