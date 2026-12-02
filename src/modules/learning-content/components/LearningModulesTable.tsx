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
import type { LearningModuleRecord } from "../db";

interface LearningModulesTableProps {
  modules: LearningModuleRecord[];
}

export function LearningModulesTable({ modules }: LearningModulesTableProps) {
  if (modules.length === 0) {
    return (
      <EmptyState
        title="No learning modules authored"
        description="Curriculum modules and lesson plans will appear here once created in Supabase."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Module Title</TableHead>
          <TableHead>Summary</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {modules.map((mod) => (
          <TableRow key={mod.id}>
            <TableCell className="font-medium">{mod.title}</TableCell>
            <TableCell className="text-muted-foreground">{mod.summary}</TableCell>
            <TableCell>
              <Badge variant={mod.is_published ? "default" : "outline"}>
                {mod.is_published ? "Published" : "Draft"}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
