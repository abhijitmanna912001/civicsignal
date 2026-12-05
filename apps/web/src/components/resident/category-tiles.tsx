import Link from "next/link";

import { CATEGORIES, CATEGORY_META } from "@/lib/civic";

export function CategoryTiles() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {CATEGORIES.map((category) => {
        const { label, hint, icon: Icon } = CATEGORY_META[category];
        return (
          <li key={category}>
            <Link
              href={`/report?category=${category}`}
              className="group flex h-full flex-col gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-signal hover:bg-signal-tint/40"
            >
              <Icon aria-hidden className="size-6 text-signal" />
              <span>
                <span className="block font-semibold">{label}</span>
                <span className="mt-0.5 block text-sm text-slate">{hint}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
