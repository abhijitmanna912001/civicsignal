import { CATEGORIES, CATEGORY_META } from "@/lib/civic";
import type { SampleReport } from "@/lib/mock/reports";

export function CategoryBars({ reports }: { reports: SampleReport[] }) {
  const rows = CATEGORIES.map((category) => ({
    category,
    count: reports.filter((r) => r.category === category).length,
  })).sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="grid gap-3">
      {rows.map(({ category, count }) => {
        const { label, icon: Icon } = CATEGORY_META[category];
        return (
          <li key={category} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3 text-sm">
            <span className="flex items-center gap-2">
              <Icon aria-hidden className="size-4 text-signal" />
              {label}
            </span>
            <span className="h-2 rounded-full bg-muted" aria-hidden>
              <span className="block h-full rounded-full bg-signal" style={{ width: `${(count / max) * 100}%` }} />
            </span>
            <span className="text-right font-semibold tabular-nums">{count}</span>
          </li>
        );
      })}
    </ul>
  );
}
