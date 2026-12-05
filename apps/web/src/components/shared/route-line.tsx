import type { Status } from "@/lib/civic";
import { cn } from "@/lib/utils";

export type RouteLineReport = { status: Status; assigned: boolean };

// A report's progress drawn like a transit line: one stop per stage.
const STOPS = ["Reported", "Assigned", "In progress", "Resolved"] as const;

function reachedStops(report: RouteLineReport): number {
  if (report.status === "RESOLVED") return 4;
  if (report.status === "IN_PROGRESS") return 3;
  if (report.assigned) return 2;
  return 1;
}

export function RouteLine({ report, className }: { report: RouteLineReport; className?: string }) {
  if (report.status === "REJECTED") {
    return (
      <p className={cn("text-sm text-slate", className)}>
        Closed without action. See the latest update for the reason.
      </p>
    );
  }
  const reached = reachedStops(report);
  const current = STOPS[reached - 1];
  return (
    <div className={className}>
      <ol className="relative grid grid-cols-4" aria-label={`Progress: ${current}, stop ${reached} of ${STOPS.length}`}>
        {STOPS.map((stop, i) => {
          const done = i < reached;
          const isCurrent = i === reached - 1;
          return (
            <li key={stop} className="relative flex flex-col items-start gap-2" aria-current={isCurrent ? "step" : undefined}>
              {i < STOPS.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute left-2 top-[7px] h-1 w-full rounded-full",
                    i < reached - 1 ? "bg-signal" : "bg-rule",
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative z-10 size-[18px] rounded-full border-[3px]",
                  done ? "border-signal bg-white" : "border-rule bg-card",
                  isCurrent && "border-signal bg-signal ring-4 ring-signal-tint",
                )}
              />
              <span className={cn("pr-1 text-xs leading-tight", done ? "font-semibold text-ink" : "text-slate")}>
                {stop}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
