import { PRIORITY_META, priorityBand } from "@/lib/civic";
import { cn } from "@/lib/utils";

// Score plus band. The band is never conveyed by colour alone: the label is always shown.
export function PriorityBadge({ score, className }: { score: number; className?: string }) {
  const band = priorityBand(score);
  const meta = PRIORITY_META[band];
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm", className)}>
      <span className="w-8 text-right font-semibold tabular-nums">{score}</span>
      <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", meta.className)}>{meta.label}</span>
    </span>
  );
}
