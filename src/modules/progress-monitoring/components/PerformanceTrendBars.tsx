import { EmptyState } from "@/shared/ui/empty-state";
import type { DailyPerformanceTrendPoint } from "../calculations";

interface PerformanceTrendBarsProps {
  trend: DailyPerformanceTrendPoint[];
}

export function PerformanceTrendBars({ trend }: PerformanceTrendBarsProps) {
  if (trend.length === 0) {
    return (
      <EmptyState
        title="No assessment trend data yet"
        description="Daily average scores appear automatically once students submit graded assessments."
      />
    );
  }

  return (
    <div className="space-y-2.5">
      {trend.map((point) => (
        <div key={point.date} className="space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-muted-foreground">{point.date}</span>
            <span>
              <strong>{point.averageScorePercent}%</strong> avg ·{" "}
              {point.submissionCount} submission
              {point.submissionCount === 1 ? "" : "s"} ({point.passCount} passed)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary"
              style={{ width: `${Math.min(100, Math.max(0, point.averageScorePercent))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
