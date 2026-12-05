import type { SampleReport } from "@/lib/mock/reports";
import { priorityBand } from "@/lib/civic";

// A compact count strip, read left to right like a works ledger.
export function Ledger({ reports }: { reports: SampleReport[] }) {
  const open = reports.filter((r) => r.status === "OPEN");
  const inProgress = reports.filter((r) => r.status === "IN_PROGRESS");
  const active = [...open, ...inProgress];
  const critical = active.filter((r) => priorityBand(r.priorityScore) === "critical");
  const unassigned = open.filter((r) => !r.assignee);
  const resolved = reports.filter((r) => r.status === "RESOLVED");

  const items = [
    { label: "Open", value: open.length },
    { label: "In progress", value: inProgress.length },
    { label: "Critical, not resolved", value: critical.length, tone: "hazard" as const },
    { label: "Waiting for assignment", value: unassigned.length },
    { label: "Resolved", value: resolved.length },
  ];

  return (
    <dl className="grid grid-cols-2 divide-y rounded-lg border bg-card sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col gap-1 px-4 py-3">
          <dt className="text-xs text-slate">{item.label}</dt>
          <dd className={item.tone === "hazard" && item.value > 0 ? "text-2xl font-semibold tabular-nums text-hazard" : "text-2xl font-semibold tabular-nums"}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
