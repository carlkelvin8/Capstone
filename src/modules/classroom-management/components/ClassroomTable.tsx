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
import type { ClassroomRow } from "@/shared/supabase/types";

interface ClassroomTableProps {
  classrooms: ClassroomRow[];
}

export function ClassroomTable({ classrooms }: ClassroomTableProps) {
  if (classrooms.length === 0) {
    return (
      <EmptyState
        title="No classrooms yet"
        description="Your assigned and created classrooms will appear here once Supabase is configured."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Classroom</TableHead>
          <TableHead>Join Code</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {classrooms.map((classroom) => (
          <TableRow key={classroom.id}>
            <TableCell className="font-medium">{classroom.name}</TableCell>
            <TableCell className="font-mono text-xs">{classroom.join_code}</TableCell>
            <TableCell>
              <Badge variant={classroom.is_archived ? "outline" : "secondary"}>
                {classroom.is_archived ? "Archived" : "Active"}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
