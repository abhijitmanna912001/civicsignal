"use server";

import { revalidatePath } from "next/cache";

import type { SubmitResult } from "@api/reports.ts";

import { DEV_RESIDENT_ID } from "@/lib/server/dev-resident";
import { submitReportViaGraft } from "@/lib/server/public-api";

// Server Action for the resident report form. The PublicApi Receiver (public Gateway, Graft A)
// validates again (the browser's checks are only for quick feedback), runs the AI analysis
// (Graft B to Python) and stores the report. Success is returned only after the report and its
// first status event are committed to PostgreSQL; if the AI analysis failed the report is still
// stored, marked as not assessed.
export async function submitReportAction(input: unknown): Promise<SubmitResult> {
  const source = input !== null && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const field = (key: string) => (typeof source[key] === "string" ? (source[key] as string) : "");
  const result = await submitReportViaGraft(
    {
      category: field("category"),
      title: field("title"),
      description: field("description"),
      address: field("address"),
      requestId: field("requestId"),
    },
    DEV_RESIDENT_ID,
  );
  if (result.ok) {
    // Clear prefetched copies of the report lists so the new report shows on next visit.
    revalidatePath("/");
    revalidatePath("/my-reports");
  }
  return result;
}
