import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportForm } from "@/components/resident/report-form";

export const metadata: Metadata = { title: "Report an issue" };

export default function ReportPage() {
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Report an issue</h1>
        <p className="mt-2 text-slate">Tell the city what is wrong and where. Photos come later.</p>
      </div>
      <div className="rounded-lg border bg-card p-4 sm:p-6">
        {/* The form reads ?category= on the client, so it renders inside a Suspense boundary. */}
        <Suspense fallback={<p className="text-sm text-slate">Loading the form.</p>}>
          <ReportForm />
        </Suspense>
      </div>
    </div>
  );
}
