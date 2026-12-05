import type { ResidentReportView } from "@api/reports.ts";

import { AssessmentText } from "@/components/resident/assessment-text";
import { CategoryLabel } from "@/components/shared/category-label";
import { RouteLine } from "@/components/shared/route-line";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatDateTime } from "@/lib/civic";

export function ReportCard({ report }: { report: ResidentReportView }) {
  const latest = report.timeline.at(-1);
  return (
    <article className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CategoryLabel category={report.category} className="text-slate" />
        <StatusBadge status={report.status} />
      </div>
      <h3 className="mt-2 text-lg font-semibold leading-snug">{report.title}</h3>
      <p className="mt-1 text-sm text-slate">
        {report.address ? `${report.address}. ` : ""}Reported {formatDate(report.createdAt)}.
      </p>
      <p className="mt-1 text-sm text-slate">
        <AssessmentText report={report} />
      </p>
      <RouteLine report={{ status: report.status, assigned: report.assignedTeam !== null }} className="mt-5" />
      <div className="mt-5 border-t pt-3 text-sm">
        {latest && (
          <p>
            <span className="font-semibold">Latest: </span>
            {latest.label}
            {latest.note ? `. ${latest.note}` : ""}
          </p>
        )}
        <p className="mt-1 text-xs text-slate">
          {latest ? `${formatDateTime(latest.at)}. ` : ""}Tracking code{" "}
          <span className="break-all font-mono font-semibold text-ink">{report.trackingCode}</span>
        </p>
        {report.timeline.length > 1 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-xs font-semibold text-signal">
              Full history ({report.timeline.length} updates)
            </summary>
            <ol className="mt-2 grid gap-2 border-l-2 border-rule pl-3">
              {report.timeline.map((entry, i) => (
                <li key={`${entry.at}-${i}`} className="text-xs">
                  <span className="font-semibold">{entry.label}</span>
                  {entry.note ? `. ${entry.note}` : ""}
                  <span className="block text-slate">{formatDateTime(entry.at)}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </article>
  );
}
