import { EmptyState } from "@/shared/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import type { ClassroomStudentProgressRow } from "../db";

interface ClassroomProgressTableProps {
  rows: ClassroomStudentProgressRow[];
}

export function ClassroomProgressTable({ rows }: ClassroomProgressTableProps) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="No student progress yet"
        description="Quest completions and assessment averages for enrolled students will appear here."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Student</TableHead>
          <TableHead>Completed Quests</TableHead>
          <TableHead>Quest XP</TableHead>
          <TableHead>Avg. Assessment</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.studentId}>
            <TableCell className="font-medium">{row.studentName}</TableCell>
            <TableCell>{row.completedQuests}</TableCell>
            <TableCell>{row.totalXpEarned} XP</TableCell>
            <TableCell>
              {row.averageScorePercent !== null
                ? `${row.averageScorePercent}%`
                : "—"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
