"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { ErrorState } from "@/shared/ui/error-state";
import { toggleUserStatusAction } from "../actions";

interface UserDetailActionMenuProps {
  userId: string;
  isActive: boolean;
  isSelf: boolean;
}

export function UserDetailActionMenu({
  userId,
  isActive,
  isSelf,
}: UserDetailActionMenuProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (isSelf) {
    return null;
  }

  function handleToggle() {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await toggleUserStatusAction(userId, !isActive);
      if (!res.ok) {
        setErrorMessage(res.error?.message ?? "Failed to update status.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2">
      {errorMessage ? (
        <ErrorState title="Action failed" message={errorMessage} />
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            disabled={isPending}
            aria-label="Secondary account actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={handleToggle}>
            {isActive ? "Deactivate account" : "Activate account"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
