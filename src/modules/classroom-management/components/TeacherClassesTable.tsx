import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import type { TeacherClassroomRecord } from "../db";
import { CLASSROOM_ROUTES } from "../routes";

interface TeacherClassesTableProps {
  classrooms: TeacherClassroomRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export function TeacherClassesTable({
  classrooms,
  totalCount,
  page,
  pageSize,
}: TeacherClassesTableProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (classrooms.length === 0) {
    return (
      <EmptyState
        title="No assigned classrooms"
        description="Classrooms assigned to you by an administrator will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Classroom</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead>Grade Level</TableHead>
            <TableHead>Join Code</TableHead>
            <TableHead>Status</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {classrooms.map((cls) => (
            <TableRow key={cls.id}>
              <TableCell className="font-medium">
                <Link
                  href={CLASSROOM_ROUTES.detail(cls.id)}
                  className="hover:underline"
                >
                  {cls.name}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {cls.subject?.name ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {cls.grade_level?.name ?? "—"}
              </TableCell>
              <TableCell className="font-mono text-xs">{cls.join_code}</TableCell>
              <TableCell>
                <Badge variant={cls.is_archived ? "outline" : "secondary"}>
                  {cls.is_archived ? "Archived" : "Active"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={CLASSROOM_ROUTES.attendance(cls.id)}>Take attendance</Link>
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {classrooms.length} of {totalCount} classes (Page {page} of{" "}
          {totalPages})
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            asChild={page > 1}
          >
            {page > 1 ? (
              <Link href={`${CLASSROOM_ROUTES.teacherList}?page=${page - 1}`}>
                Previous
              </Link>
            ) : (
              <span>Previous</span>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            asChild={page < totalPages}
          >
            {page < totalPages ? (
              <Link href={`${CLASSROOM_ROUTES.teacherList}?page=${page + 1}`}>
                Next
              </Link>
            ) : (
              <span>Next</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
