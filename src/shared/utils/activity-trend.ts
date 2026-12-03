export interface TrendPoint {
  label: string;
  value: number;
}

const DEFAULT_TREND_DAYS = 14;

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Counts events per calendar day for the trailing window ending at `now`. */
export function buildDailyTrend(
  events: Array<{ occurredAt: string }>,
  now: Date,
  days: number = DEFAULT_TREND_DAYS
): TrendPoint[] {
  const buckets = new Map<string, number>();
  const labels: Array<{ key: string; label: string }> = [];

  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dayKey(date);
    buckets.set(key, 0);
    labels.push({
      key,
      label: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    });
  }

  for (const event of events) {
    const parsed = new Date(event.occurredAt);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = dayKey(parsed);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  return labels.map(({ key, label }) => ({
    label,
    value: buckets.get(key) ?? 0,
  }));
}
