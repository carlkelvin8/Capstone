import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildPageWindow, type PageSlice } from "@/shared/utils/paginate";
import { cn } from "@/shared/utils/cn";

interface PaginationNavProps {
  slice: Pick<
    PageSlice<unknown>,
    "page" | "totalPages" | "totalItems" | "from" | "to"
  >;
  /** Builds the href for a given page number (keeps other query params). */
  buildHref: (page: number) => string;
  label?: string;
}

const itemBase =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs font-medium transition-colors";

export function PaginationNav({
  slice,
  buildHref,
  label = "results",
}: PaginationNavProps) {
  if (slice.totalItems === 0) return null;

  const pages = buildPageWindow(slice.page, slice.totalPages);
  const prevDisabled = slice.page <= 1;
  const nextDisabled = slice.page >= slice.totalPages;

  return (
    <nav
      aria-label={`${label} pagination`}
      className="flex flex-col items-center justify-between gap-3 pt-1 sm:flex-row"
    >
      <p className="text-xs text-muted-foreground">
        Showing{" "}
        <span className="font-semibold text-foreground">
          {slice.from}–{slice.to}
        </span>{" "}
        of <span className="font-semibold text-foreground">{slice.totalItems}</span>{" "}
        {label}
      </p>

      {slice.totalPages > 1 ? (
        <ul className="flex items-center gap-1">
          <li>
            {prevDisabled ? (
              <span
                aria-disabled="true"
                className={cn(itemBase, "cursor-not-allowed opacity-40")}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Previous page</span>
              </span>
            ) : (
              <Link
                href={buildHref(slice.page - 1)}
                scroll={false}
                className={cn(itemBase, "hover:bg-muted")}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Previous page</span>
              </Link>
            )}
          </li>
          {pages.map((p, idx) =>
            p === null ? (
              <li
                key={`gap-${idx}`}
                aria-hidden="true"
                className="px-1 text-xs text-muted-foreground"
              >
                …
              </li>
            ) : (
              <li key={p}>
                <Link
                  href={buildHref(p)}
                  scroll={false}
                  aria-current={p === slice.page ? "page" : undefined}
                  className={cn(
                    itemBase,
                    p === slice.page
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  )}
                >
                  {p}
                </Link>
              </li>
            )
          )}
          <li>
            {nextDisabled ? (
              <span
                aria-disabled="true"
                className={cn(itemBase, "cursor-not-allowed opacity-40")}
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Next page</span>
              </span>
            ) : (
              <Link
                href={buildHref(slice.page + 1)}
                scroll={false}
                className={cn(itemBase, "hover:bg-muted")}
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Next page</span>
              </Link>
            )}
          </li>
        </ul>
      ) : null}
    </nav>
  );
}
