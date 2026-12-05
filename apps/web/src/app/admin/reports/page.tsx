import type { Metadata } from "next";

import { ReportsTable } from "@/components/admin/reports-table";
import { SampleNotice } from "@/components/shared/sample-notice";
import { canonicalReports, duplicateCounts } from "@/lib/mock/reports";

export const metadata: Metadata = { title: "Reports" };

export default function AdminReportsPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-6 [&>*]:min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
          <p className="mt-1 text-sm text-slate">Sorted by priority score. Duplicates are listed under their original report.</p>
        </div>
        <SampleNotice className="sm:max-w-sm">Sample data. Assigning and status changes come with the admin connection.</SampleNotice>
      </div>
      <ReportsTable reports={canonicalReports()} duplicateCounts={duplicateCounts()} />
    </div>
  );
}
