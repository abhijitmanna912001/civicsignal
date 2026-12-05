import type { ReactNode } from "react";

import { MobileTabBar, SiteHeader } from "@/components/resident/site-header";

export default function ResidentLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 sm:pb-16 sm:pt-10">{children}</main>
      <MobileTabBar />
    </>
  );
}
