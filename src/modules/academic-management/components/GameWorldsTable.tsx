"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { deleteWorldAction, toggleWorldStatusAction } from "../actions";
import type { GameWorldRecord } from "../db";
import { ACADEMIC_ROUTES } from "../routes";

interface GameWorldsTableProps {
  worlds: GameWorldRecord[];
}

export function GameWorldsTable({ worlds }: GameWorldsTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleAction(fn: () => Promise<{ ok: boolean; error?: { message: string } }>) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Operation failed.");
        return;
      }
      router.refresh();
    });
  }

  if (worlds.length === 0) {
    return (
      <EmptyState
        title="No game worlds configured"
        description="Configure 2D Tiled map templates, world assets, and subject associations."
        action={
          <Button asChild variant="outline">
            <Link href={ACADEMIC_ROUTES.worldCreate}>Add Game World</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <ErrorState title="Action blocked" message={errorMessage} />
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>World Name</TableHead>
            <TableHead>Template</TableHead>
            <TableHead>Tiled Map</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {worlds.map((world) => (
            <TableRow key={world.id}>
              <TableCell className="font-medium">
                <Link
                  href={ACADEMIC_ROUTES.worldDetail(world.id)}
                  className="hover:underline"
                >
                  {world.title}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {world.map_template}
              </TableCell>
              <TableCell className="font-mono text-xs">
                {world.tiled_map_path}
              </TableCell>
              <TableCell>
                <Badge variant={world.is_active ? "outline" : "destructive"}>
                  {world.is_active ? "Active" : "Inactive"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={`Actions for ${world.title}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.worldDetail(world.id)}>
                        View details
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={ACADEMIC_ROUTES.worldEdit(world.id)}>Edit</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        handleAction(() =>
                          toggleWorldStatusAction(world.id, !world.is_active)
                        )
                      }
                    >
                      {world.is_active ? "Deactivate" : "Activate"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleAction(() => deleteWorldAction(world.id))}
                      className="text-destructive"
                    >
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
