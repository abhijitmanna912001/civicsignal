// PublicApi Receiver entry (ARCHITECTURE.md 4.1), hosted by the public Gateway (gg#1, port 4001):
//   gg --runtime nodejs --modules <repo>/services/api/dist/src/receiver.js --types PublicApi ...
// Build: npm run build:receiver (CommonJS; `export =` is what exposes types, INTEGRATION_PROOF.md 6.1).
//
// Graftcode contract rules (CLAUDE.md, "Experimentally verified"):
// - primitive parameters only; results are JSON strings (object returns do not cross the Gateway);
// - Callers use GraftConfig.stateless = false (these methods are async);
// - methods never throw: internal errors become a generic JSON failure, never a message that
//   could carry connection details.
// Must stay the first import: patches TextDecoder before Prisma's WASM glue loads (see file).
import "./gateway-runtime.ts";
import { listResidentReports, submitReport, type ListResult, type SubmitResult } from "./reports.ts";

const UNAVAILABLE = "The reports service is not reachable right now.";

function logError(operation: string, error: unknown) {
  const name = error instanceof Error ? error.name : typeof error;
  console.error(`[civicsignal] PublicApi.${operation} failed: ${name}`);
}

class PublicApi {
  static ping(): string {
    return "civicsignal-public-api:ok";
  }

  // Interim resident grouping: residentId is supplied by the trusted Next.js server
  // (DEV_RESIDENT_ID). It groups reports; it is not authentication (decision log, Hour 2).
  static async submitReport(
    residentId: string,
    category: string,
    title: string,
    description: string,
    address: string,
    requestId: string,
  ): Promise<string> {
    let result: SubmitResult;
    try {
      result = await submitReport({ category, title, description, address, requestId }, String(residentId));
    } catch (error) {
      logError("submitReport", error);
      result = { ok: false, reason: "unavailable", message: UNAVAILABLE };
    }
    return JSON.stringify(result);
  }

  // openOnly: "open" lists OPEN and IN_PROGRESS reports, anything else lists all.
  static async listResidentReports(residentId: string, filter: string): Promise<string> {
    let result: ListResult;
    try {
      result = await listResidentReports(String(residentId), { openOnly: filter === "open" });
    } catch (error) {
      logError("listResidentReports", error);
      result = { ok: false, message: UNAVAILABLE };
    }
    return JSON.stringify(result);
  }
}

export = { PublicApi };
