"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

interface FilterOption {
  value: string;
  label: string;
}

interface AcademicFilterBarProps {
  basePath: string;
  placeholder: string;
  initialQuery: string;
  initialStatus: string;
  statusOptions?: FilterOption[];
  extraFilterName?: string;
  extraFilterLabel?: string;
  extraFilterValue?: string;
  extraFilterOptions?: FilterOption[];
}

export function AcademicFilterBar({
  basePath,
  placeholder,
  initialQuery,
  initialStatus,
  statusOptions = [
    { value: "all", label: "All statuses" },
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
  ],
  extraFilterName,
  extraFilterLabel,
  extraFilterValue = "all",
  extraFilterOptions,
}: AcademicFilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [status, setStatus] = useState(initialStatus);
  const [extraValue, setExtraValue] = useState(extraFilterValue);

  function apply(nextQ: string, nextStatus: string, nextExtra: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextQ.trim()) params.set("q", nextQ.trim());
    else params.delete("q");

    if (nextStatus !== "all") params.set("status", nextStatus);
    else params.delete("status");

    if (extraFilterName) {
      if (nextExtra !== "all") params.set(extraFilterName, nextExtra);
      else params.delete(extraFilterName);
    }

    router.push(`${basePath}?${params.toString()}`);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        apply(query, status, extraValue);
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
        aria-label="Filter by status"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          apply(query, e.target.value, extraValue);
        }}
        className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {statusOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {extraFilterName && extraFilterOptions ? (
        <select
          aria-label={extraFilterLabel ?? extraFilterName}
          value={extraValue}
          onChange={(e) => {
            setExtraValue(e.target.value);
            apply(query, status, e.target.value);
          }}
          className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {extraFilterOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : null}
      <Button type="submit" variant="outline" size="sm">
        Search
      </Button>
    </form>
  );
}
