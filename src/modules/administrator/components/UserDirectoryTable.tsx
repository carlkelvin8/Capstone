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
import type { ProfileRow } from "@/shared/supabase/types";
import { toggleUserStatusAction } from "../actions";
import { ADMIN_ROUTES } from "../routes";

interface UserDirectoryTableProps {
  users: ProfileRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  currentAdminId: string;
}

export function UserDirectoryTable({
  users,
  totalCount,
  page,
  pageSize,
  currentAdminId,
}: UserDirectoryTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function handleToggleStatus(userId: string, nextIsActive: boolean) {
    setActionError(null);
    startTransition(async () => {
      const res = await toggleUserStatusAction(userId, nextIsActive);
      if (!res.ok) {
        setActionError(res.error?.message ?? "Failed to update account status.");
        return;
      }
      router.refresh();
    });
  }

  if (users.length === 0) {
    return (
      <EmptyState
        title="No matching users"
        description="No accounts match your current search or filter criteria."
        action={
          <Button asChild variant="outline">
            <Link href={ADMIN_ROUTES.userCreate}>Add User</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {actionError ? (
        <ErrorState title="Action failed" message={actionError} />
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const isSelf = user.id === currentAdminId;
            return (
              <TableRow key={user.id}>
                <TableCell className="font-medium">
                  <Link
                    href={ADMIN_ROUTES.userDetail(user.id)}
                    className="hover:underline"
                  >
                    {user.full_name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {user.email}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="capitalize">
                    {user.role}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={user.is_active ? "outline" : "destructive"}>
                    {user.is_active ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        aria-label={`Actions for ${user.full_name}`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={ADMIN_ROUTES.userDetail(user.id)}>
                          View details
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href={ADMIN_ROUTES.userEdit(user.id)}>
                          Edit account
                        </Link>
                      </DropdownMenuItem>
                      {!isSelf ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              handleToggleStatus(user.id, !user.is_active)
                            }
                          >
                            {user.is_active
                              ? "Deactivate account"
                              : "Activate account"}
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {users.length} of {totalCount} accounts (Page {page} of{" "}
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
              <Link href={`${ADMIN_ROUTES.users}?page=${page - 1}`}>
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
              <Link href={`${ADMIN_ROUTES.users}?page=${page + 1}`}>Next</Link>
            ) : (
              <span>Next</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
