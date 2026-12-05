import Link from "next/link";
import { Suspense } from "react";

import { CategoryTiles } from "@/components/resident/category-tiles";
import { DevIdentityNotice, ReportList, ReportListSkeleton } from "@/components/resident/report-list";

export default function ResidentHome() {
  return (
    <div className="grid gap-12">
      <section aria-labelledby="report-heading" className="grid gap-6">
        <div className="max-w-xl">
          <h1 id="report-heading" className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            What needs fixing?
          </h1>
          <p className="mt-3 text-slate">
            Pick the closest match. It takes about a minute, and you can follow the repair from report to resolved.
          </p>
        </div>
        <CategoryTiles />
      </section>

      <section aria-labelledby="mine-heading" className="grid gap-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="mine-heading" className="text-xl font-semibold">
            Your open reports
          </h2>
          <Link href="/my-reports" className="text-sm font-semibold text-signal underline-offset-4 hover:underline">
            See all your reports
          </Link>
        </div>
        <DevIdentityNotice />
        <Suspense fallback={<ReportListSkeleton />}>
          <ReportList openOnly />
        </Suspense>
      </section>
    </div>
  );
}
