import type { Metadata } from "next";
import { Suspense } from "react";

import { DevIdentityNotice, ReportList, ReportListSkeleton } from "@/components/resident/report-list";

export const metadata: Metadata = { title: "Your reports" };

export default function MyReportsPage() {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your reports</h1>
        <p className="mt-2 text-slate">Every report you send keeps its own tracking code, even when others report the same problem.</p>
      </div>
      <DevIdentityNotice />
      <Suspense fallback={<ReportListSkeleton />}>
        <ReportList />
      </Suspense>
    </div>
  );
}
