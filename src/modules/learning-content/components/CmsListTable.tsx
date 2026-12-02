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
import type { ActionResult } from "@/shared/errors/app-error";
import type { ContentStatus } from "../schemas";

export interface CmsListItem {
  id: string;
  title: string;
  subtitle?: string;
  status: ContentStatus;
  version: number;
  detailHref: string;
  editHref: string;
  previewHref: string;
}

interface CmsListTableProps {
  items: CmsListItem[];
  emptyTitle: string;
  emptyDescription: string;
  createHref: string;
  createLabel: string;
  onStatusChange?: (
    id: string,
    status: "draft" | "published" | "archived"
  ) => Promise<ActionResult<{ id: string }>>;
}

export function CmsListTable({
  items,
  emptyTitle,
  emptyDescription,
  createHref,
  createLabel,
  onStatusChange,
}: CmsListTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleStatus(
    id: string,
    status: "draft" | "published" | "archived"
  ) {
    if (!onStatusChange) return;
    setErrorMessage(null);
    startTransition(async () => {
      const res = await onStatusChange(id, status);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to update status.");
        return;
      }
      router.refresh();
    });
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={
          <Button asChild variant="outline">
            <Link href={createHref}>{createLabel}</Link>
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
            <TableHead>Title</TableHead>
            <TableHead>Version</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <Link
                  href={item.detailHref}
                  className="font-medium hover:underline"
                >
                  {item.title}
                </Link>
                {item.subtitle ? (
                  <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                ) : null}
              </TableCell>
              <TableCell className="font-mono text-xs">v{item.version}</TableCell>
              <TableCell>
                <Badge
                  variant={
                    item.status === "published"
                      ? "default"
                      : item.status === "archived"
                        ? "destructive"
                        : "outline"
                  }
                  className="capitalize"
                >
                  {item.status}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={`Actions for ${item.title}`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={item.detailHref}>View details</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={item.editHref}>Edit</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={item.previewHref}>Preview as student</Link>
                    </DropdownMenuItem>
                    {onStatusChange ? (
                      <>
                        <DropdownMenuSeparator />
                        {item.status !== "published" ? (
                          <DropdownMenuItem
                            onClick={() => handleStatus(item.id, "published")}
                          >
                            Publish
                          </DropdownMenuItem>
                        ) : null}
                        {item.status !== "archived" ? (
                          <DropdownMenuItem
                            onClick={() => handleStatus(item.id, "archived")}
                          >
                            Archive
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() => handleStatus(item.id, "draft")}
                          >
                            Restore to draft
                          </DropdownMenuItem>
                        )}
                      </>
                    ) : null}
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
