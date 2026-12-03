export const DEFAULT_PAGE_SIZE = 10;

export interface PageSlice<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  /** 1-based index of first item on the page (0 when empty). */
  from: number;
  /** 1-based index of last item on the page (0 when empty). */
  to: number;
}

/** Parses a raw `?page=` query value into a safe positive integer. */
export function parsePageParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** Slices an in-memory list into a page; the page is clamped to a valid range. */
export function paginate<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number = DEFAULT_PAGE_SIZE
): PageSlice<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const start = (page - 1) * size;
  const slice = items.slice(start, start + size);

  return {
    items: slice,
    page,
    pageSize: size,
    totalItems,
    totalPages,
    from: slice.length === 0 ? 0 : start + 1,
    to: slice.length === 0 ? 0 : start + slice.length,
  };
}

/** Page numbers to render, with `null` marking an ellipsis gap. */
export function buildPageWindow(
  page: number,
  totalPages: number
): Array<number | null> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);
  const result: Array<number | null> = [];
  sorted.forEach((p, idx) => {
    const prev = sorted[idx - 1];
    if (prev !== undefined && p - prev > 1) result.push(null);
    result.push(p);
  });
  return result;
}
