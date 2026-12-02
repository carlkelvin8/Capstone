"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { ADMIN_ROUTES } from "../routes";

interface UserFiltersBarProps {
  initialQuery: string;
  initialRole: string;
  initialStatus: string;
}

export function UserFiltersBar({
  initialQuery,
  initialRole,
  initialStatus,
}: UserFiltersBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [role, setRole] = useState(initialRole);
  const [status, setStatus] = useState(initialStatus);

  function applyFilters(nextQuery: string, nextRole: string, nextStatus: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    else params.delete("q");

    if (nextRole !== "all") params.set("role", nextRole);
    else params.delete("role");

    if (nextStatus !== "all") params.set("status", nextStatus);
    else params.delete("status");

    params.set("page", "1");
    router.push(`${ADMIN_ROUTES.users}?${params.toString()}`);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters(query, role, status);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      <Input
        aria-label="Search users"
        placeholder="Search by name or email..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="sm:max-w-xs"
      />
      <select
        aria-label="Filter by role"
        value={role}
        onChange={(e) => {
          setRole(e.target.value);
          applyFilters(query, e.target.value, status);
        }}
        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="all">All roles</option>
        <option value="admin">Administrator</option>
        <option value="teacher">Teacher</option>
        <option value="student">Student</option>
      </select>
      <select
        aria-label="Filter by status"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          applyFilters(query, role, e.target.value);
        }}
        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="all">All statuses</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </select>
      <Button type="submit" variant="outline" size="sm">
        Search
      </Button>
    </form>
  );
}
