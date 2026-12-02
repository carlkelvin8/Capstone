"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface CmsFilterBarProps {
  basePath: string;
  placeholder: string;
  initialQuery: string;
  initialStatus: string;
}

export function CmsFilterBar({
  basePath,
  placeholder,
  initialQuery,
  initialStatus,
}: CmsFilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);

  function apply(nextQ: string, nextStatus: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextQ.trim()) params.set("q", nextQ.trim());
    else params.delete("q");

    if (nextStatus !== "all") params.set("status", nextStatus);
    else params.delete("status");

    router.push(`${basePath}?${params.toString()}`);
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
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="sm:max-w-xs"
      />
      <select
        aria-label="Filter by content status"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          apply(query, e.target.value);
        }}
        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <option value="all">All states</option>
        <option value="draft">Draft</option>
        <option value="published">Published</option>
        <option value="archived">Archived</option>
      </select>
      <Button type="submit" variant="outline" size="sm">
        Search
      </Button>
    </form>
  );
}
