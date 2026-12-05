"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { CategoryLabel } from "@/components/shared/category-label";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORIES, CATEGORY_META, STATUSES, STATUS_META, formatDate } from "@/lib/civic";
import type { SampleReport } from "@/lib/mock/reports";

type Props = {
  reports: SampleReport[]; // canonical reports, already sorted by priority
  duplicateCounts: Record<string, number>; // trackingCode -> linked duplicates
  limit?: number;
  showFilters?: boolean;
};

export function ReportsTable({ reports, duplicateCounts, limit, showFilters = true }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [category, setCategory] = useState("ALL");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = reports.filter(
      (r) =>
        (status === "ALL" || r.status === status) &&
        (category === "ALL" || r.category === category) &&
        (!q || `${r.title} ${r.address} ${r.trackingCode}`.toLowerCase().includes(q)),
    );
    return limit ? filtered.slice(0, limit) : filtered;
  }, [reports, query, status, category, limit]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {showFilters && (
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem_12rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="report-search" className="text-xs text-slate">
              Search
            </Label>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate" />
              <Input
                id="report-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Title, address or tracking code"
                className="h-10 pl-9"
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="status-filter" className="text-xs text-slate">
              Status
            </Label>
            <NativeSelect id="status-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ALL">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="category-filter" className="text-xs text-slate">
              Category
            </Label>
            <NativeSelect id="category-filter" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ALL">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-36">Priority</TableHead>
              <TableHead>Report</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assigned to</TableHead>
              <TableHead className="text-right">Reported</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const dupes = duplicateCounts[r.trackingCode] ?? 0;
              return (
                <TableRow key={r.id}>
                  <TableCell>
                    <PriorityBadge score={r.priorityScore} />
                  </TableCell>
                  <TableCell className="min-w-64">
                    <p className="font-semibold leading-snug">{r.title}</p>
                    <p className="mt-0.5 text-xs text-slate">
                      {r.trackingCode}. {r.address}
                      {r.supportCount > 1 ? `. ${r.supportCount} residents` : ""}
                      {dupes > 0 ? `, ${dupes} linked duplicate${dupes > 1 ? "s" : ""}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    <CategoryLabel category={r.category} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {r.assignee ? (
                      <>
                        <span className="block">{r.assignee.name}</span>
                        <span className="block text-xs text-slate">{r.assignee.team}</span>
                      </>
                    ) : (
                      <span className="text-slate">Not assigned</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">{formatDate(r.createdAt)}</TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-10 text-center text-slate">
                  No reports match these filters. Clear the search or choose another status.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
