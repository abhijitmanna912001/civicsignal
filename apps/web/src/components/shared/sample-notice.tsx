import type { ReactNode } from "react";
import { Info } from "lucide-react";

import { cn } from "@/lib/utils";

// Marks every screen that shows sample data instead of live data.
export function SampleNotice({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <p
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-md border border-dashed border-slate/40 bg-card px-3 py-2 text-xs text-slate",
        className,
      )}
    >
      <Info aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{children ?? "Sample data. Reports shown here are examples, not live city records."}</span>
    </p>
  );
}
