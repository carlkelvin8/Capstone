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
import type { MiniGameRecord } from "../db";
import { resolveCanonicalTemplateSlug } from "../registry";
import { MINI_GAMES_ROUTES } from "../routes";

interface MiniGamesTableProps {
  miniGames: MiniGameRecord[];
}

export function MiniGamesTable({ miniGames }: MiniGamesTableProps) {
  if (miniGames.length === 0) {
    return (
      <EmptyState
        title="No mini-games available"
        description="Published multiple-choice, matching, and sorting challenges will appear here."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Challenge</TableHead>
          <TableHead>Template</TableHead>
          <TableHead>Passing</TableHead>
          <TableHead className="w-28 text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {miniGames.map((game) => {
          const canonical = resolveCanonicalTemplateSlug(game.game_type);
          return (
            <TableRow key={game.id}>
              <TableCell className="font-medium">{game.title}</TableCell>
              <TableCell>
                <Badge variant="secondary" className="capitalize">
                  {canonical.replace("_", " ")}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {game.passing_score ?? 70}%
              </TableCell>
              <TableCell className="text-right">
                <Button asChild size="sm" variant="outline">
                  <Link href={MINI_GAMES_ROUTES.studentPlay(game.id)}>
                    Start
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
