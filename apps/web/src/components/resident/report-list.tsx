import Link from "next/link";
import { CircleAlert } from "lucide-react";

import { ReportCard } from "@/components/resident/report-card";
import { SampleNotice } from "@/components/shared/sample-notice";
import { getMyReports } from "@/lib/server/resident-reports";

// Live list of the (development) resident's reports, read from PostgreSQL on every request.
// Render inside <Suspense fallback={<ReportListSkeleton />}>.
export async function ReportList({ openOnly = false }: { openOnly?: boolean }) {
  const result = await getMyReports({ openOnly });

  if (!result.ok) {
    return (
      <div role="alert" className="flex items-start gap-2 rounded-lg border border-hazard/40 bg-card p-4 text-sm">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-hazard" />
        <div>
          <p className="font-semibold">We could not load your reports.</p>
          <p className="mt-1 text-slate">{result.message} Your reports are safe. Reload the page to try again.</p>
        </div>
      </div>
    );
  }

  if (result.reports.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-6 text-center">
        <p className="font-semibold">{openOnly ? "No open reports." : "You have not sent any reports yet."}</p>
        <p className="mt-1 text-sm text-slate">
          {openOnly ? "Anything you report and that is still being worked on shows up here." : "Your reports and their progress will appear here."}
        </p>
        <Link href="/report" className="mt-4 inline-block text-sm font-semibold text-signal underline-offset-4 hover:underline">
          Report an issue
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {result.reports.map((report) => (
        <ReportCard key={report.trackingCode} report={report} />
      ))}
    </div>
  );
}

export function ReportListSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading your reports">
      {[0, 1].map((i) => (
        <div key={i} className="h-56 animate-pulse rounded-lg border bg-card" />
      ))}
    </div>
  );
}

// Shown wherever "your reports" appear: there are no resident accounts yet.
export function DevIdentityNotice() {
  return (
    <SampleNotice>
      Development mode: there are no resident accounts yet, so this list shows every report sent from this site, not only
      yours. Reports are live records from the database.
    </SampleNotice>
  );
}
