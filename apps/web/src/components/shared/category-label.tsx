import { CATEGORY_META, type Category } from "@/lib/civic";
import { cn } from "@/lib/utils";

export function CategoryLabel({ category, className }: { category: Category; className?: string }) {
  const { label, icon: Icon } = CATEGORY_META[category];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", className)}>
      <Icon aria-hidden className="size-4 text-signal" />
      {label}
    </span>
  );
}
