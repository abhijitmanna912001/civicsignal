import type { Metadata } from "next";
import Link from "next/link";

import { CategoryBars } from "@/components/admin/category-bars";
import { Ledger } from "@/components/admin/ledger";
import { ReportsTable } from "@/components/admin/reports-table";
import { StatusBar } from "@/components/admin/status-bar";
import { SampleNotice } from "@/components/shared/sample-notice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/civic";
import { SAMPLE_AS_OF, canonicalReports, duplicateCounts } from "@/lib/mock/reports";

export const metadata: Metadata = { title: "Overview" };

export default function AdminOverview() {
  const reports = canonicalReports();
  const active = reports.filter((r) => r.status === "OPEN" || r.status === "IN_PROGRESS");
  return (
    <div className="mx-auto grid max-w-6xl gap-6 [&>*]:min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-slate">Figures as of {formatDateTime(SAMPLE_AS_OF)}. Duplicates are counted under their original report.</p>
        </div>
        <SampleNotice className="sm:max-w-sm">Sample data. Not connected to the reports database yet.</SampleNotice>
      </div>

      <Ledger reports={reports} />

      <div className="grid gap-6 md:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>By status</CardTitle>
          </CardHeader>
          <CardContent>
            <StatusBar reports={reports} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>By category</CardTitle>
          </CardHeader>
          <CardContent>
            <CategoryBars reports={reports} />
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="queue-heading" className="grid grid-cols-[minmax(0,1fr)] content-start gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="queue-heading" className="text-lg font-semibold">
            Highest priority, not resolved
          </h2>
          <Link href="/admin/reports" className="text-sm font-semibold text-signal underline-offset-4 hover:underline">
            Open the full list
          </Link>
        </div>
        <ReportsTable reports={active} duplicateCounts={duplicateCounts()} limit={5} showFilters={false} />
      </section>
    </div>
  );
}
