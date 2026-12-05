import Link from "next/link";

import { cn } from "@/lib/utils";

export function Wordmark({ className, suffix }: { className?: string; suffix?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span aria-hidden className="grid size-7 place-items-center rounded-md bg-signal">
        <span className="h-1 w-3.5 rounded-full bg-marking" />
      </span>
      CivicSignal
      {suffix && <span className="hidden font-normal text-slate sm:inline">{suffix}</span>}
    </span>
  );
}

const NAV = [
  { href: "/report", label: "Report an issue" },
  { href: "/my-reports", label: "Your reports" },
];

export function SiteHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="rounded-md">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary">
              {item.label}
            </Link>
          ))}
        </nav>
        <Link href="/admin" className="rounded-md px-2 py-2 text-sm text-slate hover:text-ink">
          Staff sign-in
        </Link>
      </div>
    </header>
  );
}

// Thumb-reachable navigation for phones.
export function MobileTabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t bg-card pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      {NAV.map((item) => (
        <Link key={item.href} href={item.href} className="py-3.5 text-center text-sm font-semibold">
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
