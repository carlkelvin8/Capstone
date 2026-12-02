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
import type { QuestRow } from "@/shared/supabase/types";

interface QuestTableProps {
  quests: QuestRow[];
  emptyTitle: string;
  emptyDescription: string;
}

export function QuestTable({
  quests,
  emptyTitle,
  emptyDescription,
}: QuestTableProps) {
  if (quests.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Quest Title</TableHead>
          <TableHead>XP Reward</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {quests.map((quest) => (
          <TableRow key={quest.id}>
            <TableCell className="font-medium">{quest.title}</TableCell>
            <TableCell>{quest.xp_reward} XP</TableCell>
            <TableCell>
              <Badge variant={quest.status === "published" ? "default" : "outline"}>
                {quest.status}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
