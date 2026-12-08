import { PaginationNav } from "@/shared/ui/pagination-nav";

interface Props {
  path: string;
  query: Record<string, string>;
  pageParam: string;
  section: string;
  label: string;
  page: number;
  pageSize: number;
  total: number;
}

/** Page metadata from an already paginated database response. */
export function ProgressPagination({ path, query, pageParam, section, label, page, pageSize, total }: Props) {
  if (total <= pageSize) return null;
  return (
    <PaginationNav
      label={label}
      slice={{
        page,
        totalPages: Math.ceil(total / pageSize),
        totalItems: total,
        from: (page - 1) * pageSize + 1,
        to: Math.min(page * pageSize, total),
      }}
      buildHref={(next) => {
        const params = new URLSearchParams(query);
        params.set(pageParam, String(next));
        return `${path}?${params.toString()}#${section}`;
      }}
    />
  );
}
