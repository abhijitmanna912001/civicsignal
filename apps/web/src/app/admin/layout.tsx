import type { ReactNode } from "react";
import Link from "next/link";

import { AdminNav } from "@/components/admin/admin-nav";
import { Wordmark } from "@/components/resident/site-header";

// Admin shell. Sign-in and the session check arrive with the admin Gateway (Hour 6); until then
// these screens show sample data only.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="border-b bg-card lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex h-14 items-center justify-between gap-4 px-4 lg:h-auto lg:flex-col lg:items-stretch lg:gap-6 lg:py-5">
          <Link href="/admin" className="rounded-md">
            <Wordmark suffix="Works desk" />
          </Link>
          <div className="lg:hidden">
            <AdminNav orientation="horizontal" />
          </div>
          <div className="hidden lg:block">
            <AdminNav />
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
