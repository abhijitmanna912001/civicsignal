import "server-only";

import { GraftConfig, PublicApi } from "@graft/npm-civicsignal-public-api_rh4k6r";

import type { ListResult, SubmitResult } from "@api/reports.ts";

// Graft A Caller for the PublicApi Receiver (public Gateway, gg#1). Server-side only: the
// Next.js server calls the Receiver, which alone owns PostgreSQL (decision log, Hour 3).
//
// - GraftConfig is set once, before the first call (the SDK caches it).
// - stateless = false: PublicApi methods are async, and with stateless = true async results
//   arrive as an InvocationContext handle (INTEGRATION_PROOF.md section 6).
// - Results are JSON strings; they are parsed and shape-checked here.
// - Never throws: Gateway problems become a generic "unavailable" result. Error details stay out
//   of the response and the log (class name only).

const UNAVAILABLE = "The reports service is not reachable right now.";

// The Graft SDK waits up to 180 s for a response. A submission includes AI analysis (bounded at
// 8 s in the Receiver) and a database write, so 20 s is ample. If the call times out but the
// Receiver still stores the report, the form's retry reuses the same requestId and gets that
// stored report back.
const CALL_TIMEOUT_MS = Number(process.env.PUBLIC_API_TIMEOUT_MS) > 0 ? Number(process.env.PUBLIC_API_TIMEOUT_MS) : 20_000;

let configured = false;
function configure() {
  if (configured) return;
  GraftConfig.host = process.env.PUBLIC_API_WS || "ws://localhost:4001/ws";
  GraftConfig.stateless = false;
  configured = true;
}

async function call(operation: string, invoke: () => Promise<unknown>): Promise<Record<string, unknown> | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    configure();
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { name: "GraftCallTimeout" })), CALL_TIMEOUT_MS);
    });
    const raw = await Promise.race([invoke(), timeout]);
    if (typeof raw !== "string") throw Object.assign(new Error("non-string result"), { name: "UnexpectedResult" });
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || typeof (parsed as { ok?: unknown }).ok !== "boolean") {
      throw Object.assign(new Error("unexpected shape"), { name: "UnexpectedResult" });
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    console.error(`[civicsignal] PublicApi.${operation} via Graft A failed: ${error instanceof Error ? error.name : typeof error}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type ReportInput = {
  category: string;
  title: string;
  description: string;
  address: string;
  requestId: string;
};

export async function submitReportViaGraft(input: ReportInput, residentId: string): Promise<SubmitResult> {
  const str = (value: unknown) => (typeof value === "string" ? value : "");
  const result = await call("submitReport", () =>
    PublicApi.submitReport(residentId, str(input.category), str(input.title), str(input.description), str(input.address), str(input.requestId)),
  );
  return (result as SubmitResult | null) ?? { ok: false, reason: "unavailable", message: UNAVAILABLE };
}

export async function listResidentReportsViaGraft(residentId: string, options: { openOnly?: boolean } = {}): Promise<ListResult> {
  const result = await call("listResidentReports", () => PublicApi.listResidentReports(residentId, options.openOnly ? "open" : "all"));
  return (result as ListResult | null) ?? { ok: false, message: UNAVAILABLE };
}
