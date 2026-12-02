"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { CLASSROOM_ROUTES } from "../routes";

interface TeacherClassesFilterBarProps {
  initialQuery: string;
  initialStatus: string;
}

export function TeacherClassesFilterBar({
  initialQuery,
  initialStatus,
}: TeacherClassesFilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);

  function apply(nextQ: string, nextStatus: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextQ.trim()) params.set("q", nextQ.trim());
    else params.delete("q");

    if (nextStatus !== "active") params.set("status", nextStatus);
    else params.delete("status");

    params.set("page", "1");
    router.push(`${CLASSROOM_ROUTES.teacherList}?${params.toString()}`);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        apply(query, status);
      }}
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      <Input
        aria-label="Search my classes"
        placeholder="Search by class name or join code..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="sm:max-w-xs"
      />
      <select
        aria-label="Filter by status"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          apply(query, e.target.value);
        }}
        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="active">Active</option>
        <option value="archived">Archived</option>
        <option value="all">All</option>
      </select>
      <Button type="submit" variant="outline" size="sm">
        Search
      </Button>
    </form>
  );
}
