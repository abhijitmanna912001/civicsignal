import { STATUSES, STATUS_META } from "@/lib/civic";
import type { SampleReport } from "@/lib/mock/reports";
import { cn } from "@/lib/utils";

const SEGMENT: Record<(typeof STATUSES)[number], string> = {
  OPEN: "bg-ink",
  IN_PROGRESS: "bg-signal/60",
  RESOLVED: "bg-signal",
  REJECTED: "bg-rule",
};

export function StatusBar({ reports }: { reports: SampleReport[] }) {
  const total = reports.length;
  const counts = STATUSES.map((status) => ({ status, count: reports.filter((r) => r.status === status).length }));
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        {counts.map(({ status, count }) =>
          count > 0 ? (
            <span key={status} className={cn("h-full", SEGMENT[status])} style={{ width: `${(count / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {counts.map(({ status, count }) => (
          <li key={status} className="flex items-center gap-2">
            <span aria-hidden className={cn("size-2.5 rounded-full", SEGMENT[status])} />
            {STATUS_META[status].label}
            <span className="font-semibold tabular-nums">{count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
