// Resident report logic: validation, submission and resident-facing queries.
//
// Core of the PublicApi Receiver (ARCHITECTURE.md 4.1; wrapped by src/receiver.ts). Hour 3: the
// Next.js server reaches it through the public Gateway (Graft A); this module alone owns Prisma
// and PostgreSQL. AI analysis goes to the Python Receiver through Graft B (src/analysis.ts).
//
// Contract rules kept from the Graftcode findings: no Prisma, DB or Date types leave this module.
// Results are plain JSON-safe objects with ISO-8601 date strings and no reporter PII.
import { randomBytes } from "node:crypto";

import { Prisma } from "../generated/prisma/client.ts";
import { analyzeReport, type Analysis, type DuplicateCandidate } from "./analysis.ts";
import { CATEGORIES, type AnalysisStatus, type Category, type Status } from "./categories.ts";
import { getPrisma } from "./db.ts";

export { ANALYSIS_STATUSES, CATEGORIES, STATUSES } from "./categories.ts";
export type { AnalysisStatus, Category, Status } from "./categories.ts";

// Limits mirror the column sizes in prisma/schema.prisma. Reject, never truncate (ARCHITECTURE.md 3.7).
export const LIMITS = { title: 120, description: 2000, address: 300 } as const;

// ARCHITECTURE.md 4.4. OTHER has no listed weight: 0.
const CATEGORY_WEIGHTS: Record<Category, number> = {
  WATER_LEAK: 15,
  DRAINAGE: 12,
  POTHOLE: 10,
  STREETLIGHT: 8,
  GARBAGE: 6,
  OTHER: 0,
};

// Schema default, stored only when the AI analysis did not complete. analysisStatus (PENDING or
// FAILED) and aiSource = null mark it as "not assessed": it is a placeholder, not an assessment.
const UNASSESSED_SEVERITY = 1;

// Duplicate candidates (ARCHITECTURE.md 4.3): same category, still open, canonical, recent.
const DUPLICATE_WINDOW_DAYS = 30;
const MAX_DUPLICATE_CANDIDATES = 20;
const DAY_MS = 86_400_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESIDENT_ID_RE = /^[a-z0-9-]{1,40}$/;

// ---------------------------------------------------------------------------------------------
// Public types (JSON-safe)

export type ReportField = "category" | "title" | "description" | "address" | "requestId";
export type FieldErrors = Partial<Record<ReportField, string>>;

export type TimelineEntry = { at: string; label: string; note: string | null };

export type ResidentReportView = {
  trackingCode: string;
  title: string;
  description: string;
  category: Category;
  status: Status;
  severity: number;
  severityAssessed: boolean;
  analysisStatus: AnalysisStatus;
  aiCategory: Category | null; // AI suggestion; `category` stays the resident's choice
  aiSummary: string | null;
  linkedToExisting: boolean; // stored as a duplicate of an earlier open report
  address: string | null;
  assignedTeam: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  timeline: TimelineEntry[]; // oldest first
};

export type SubmitResult =
  | { ok: true; report: ResidentReportView; replayed: boolean }
  | { ok: false; reason: "validation"; fieldErrors: FieldErrors }
  | { ok: false; reason: "unavailable"; message: string };

export type ListResult = { ok: true; reports: ResidentReportView[] } | { ok: false; message: string };

type ValidInput = {
  category: Category;
  title: string;
  description: string;
  address: string;
  requestId: string;
};

const UNAVAILABLE_MESSAGE = "The reports database is not reachable right now.";

// ---------------------------------------------------------------------------------------------
// Validation

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === "string" ? value : null;
}

export function validateReportInput(raw: unknown): { ok: true; value: ValidInput } | { ok: false; fieldErrors: FieldErrors } {
  const source = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const errors: FieldErrors = {};

  const category = readString(source, "category");
  if (!category || !(CATEGORIES as readonly string[]).includes(category)) {
    errors.category = "Choose the kind of problem.";
  }

  const fields = [
    ["title", "Add a short title.", "Keep the title under"],
    ["description", "Describe what you see.", "Keep the description under"],
    ["address", "Add a street address or landmark.", "Keep the location under"],
  ] as const;
  const values: Partial<Record<(typeof fields)[number][0], string>> = {};
  for (const [key, missing, tooLong] of fields) {
    const value = readString(source, key)?.trim() ?? "";
    if (!value) errors[key] = missing;
    else if (value.length > LIMITS[key]) errors[key] = `${tooLong} ${LIMITS[key]} characters.`;
    else values[key] = value;
  }

  const requestId = readString(source, "requestId");
  if (!requestId || !UUID_RE.test(requestId)) {
    errors.requestId = "The form expired. Reload the page and try again.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    value: {
      category: category as Category,
      title: values.title!,
      description: values.description!,
      address: values.address!,
      requestId: requestId!.toLowerCase(),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Helpers

// ARCHITECTURE.md 3.7: 128-bit random, base64url (22 characters).
export function generateTrackingCode(): string {
  return randomBytes(16).toString("base64url");
}

export function computePriorityScore(severity: number, category: Category, supportCount = 1, daysOpen = 0): number {
  return severity * 20 + supportCount * 5 + daysOpen * 2 + CATEGORY_WEIGHTS[category];
}

function assertResidentId(residentId: string) {
  if (!RESIDENT_ID_RE.test(residentId)) throw new Error("invalid resident id");
}

// Interim resident grouping without accounts: clientRequestId = "<residentId>:<uuid>". The prefix
// is the "browser id" ARCHITECTURE.md 3.7 mentions. It groups reports; it is NOT access control.
function clientRequestIdFor(residentId: string, requestId: string) {
  return `${residentId}:${requestId}`;
}

// Log the error class and Prisma code only: driver messages can contain connection details.
function logDbError(operation: string, error: unknown) {
  const name = error instanceof Error ? error.name : typeof error;
  const code = error instanceof Prisma.PrismaClientKnownRequestError ? ` ${error.code}` : "";
  console.error(`[civicsignal] ${operation} failed: ${name}${code}`);
}

const STATUS_EVENT_LABEL: Record<Status, string> = {
  OPEN: "Reopened",
  IN_PROGRESS: "Work started",
  RESOLVED: "Resolved",
  REJECTED: "Closed",
};

// Explicit field list: reporterName and reporterContact are never selected for resident views.
const residentSelect = {
  trackingCode: true,
  title: true,
  description: true,
  category: true,
  status: true,
  severity: true,
  aiSource: true,
  aiCategory: true,
  aiSummary: true,
  analysisStatus: true,
  duplicateOfId: true,
  address: true,
  createdAt: true,
  updatedAt: true,
  resolvedAt: true,
  statusEvents: {
    select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  },
  assignments: {
    select: { assignedAt: true, unassignedAt: true, staffMember: { select: { team: true } } },
    orderBy: { assignedAt: "asc" },
  },
} satisfies Prisma.ComplaintSelect;

type ResidentRow = Prisma.ComplaintGetPayload<{ select: typeof residentSelect }>;

function toView(row: ResidentRow): ResidentReportView {
  const timeline: (TimelineEntry & { order: number })[] = [];
  for (const event of row.statusEvents) {
    timeline.push({
      at: event.createdAt.toISOString(),
      label: event.fromStatus === null ? "Reported" : STATUS_EVENT_LABEL[event.toStatus],
      note: event.note,
      order: event.createdAt.getTime(),
    });
  }
  for (const assignment of row.assignments) {
    timeline.push({
      at: assignment.assignedAt.toISOString(),
      label: `Assigned to ${assignment.staffMember.team}`,
      note: null,
      order: assignment.assignedAt.getTime(),
    });
  }
  timeline.sort((a, b) => a.order - b.order);

  const current = row.assignments.filter((a) => a.unassignedAt === null).at(-1);
  return {
    trackingCode: row.trackingCode,
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status,
    severity: row.severity,
    severityAssessed: row.analysisStatus === "COMPLETE" && row.aiSource !== null,
    analysisStatus: row.analysisStatus,
    aiCategory: row.aiCategory,
    aiSummary: row.aiSummary,
    linkedToExisting: row.duplicateOfId !== null,
    address: row.address,
    assignedTeam: current ? current.staffMember.team : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    timeline: timeline.map(({ at, label, note }) => ({ at, label, note })),
  };
}

// ---------------------------------------------------------------------------------------------
// Submission

function analysisFields(analysis: Analysis, category: Category, now: Date) {
  if (!analysis.ok) {
    // Keep the report; record that analysis was attempted and failed. Nothing is invented.
    return {
      severity: UNASSESSED_SEVERITY,
      priorityScore: computePriorityScore(UNASSESSED_SEVERITY, category),
      analysisStatus: "FAILED" as const,
      analyzedAt: now,
    };
  }
  return {
    severity: analysis.severity,
    priorityScore: computePriorityScore(analysis.severity, category),
    aiCategory: analysis.aiCategory,
    aiSummary: analysis.summary,
    aiSource: "HEURISTIC" as const, // CivicSpike is keyword/token based; no LLM is called
    analysisStatus: "COMPLETE" as const,
    analyzedAt: now,
  };
}

async function findDuplicateCandidates(category: Category, now: Date): Promise<DuplicateCandidate[]> {
  return getPrisma().complaint.findMany({
    where: {
      category,
      status: { in: ["OPEN", "IN_PROGRESS"] },
      duplicateOfId: null, // link to canonical reports only
      createdAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_DAYS * DAY_MS) },
    },
    orderBy: { createdAt: "desc" },
    take: MAX_DUPLICATE_CANDIDATES,
    select: { id: true, category: true, title: true, description: true, address: true },
  });
}

// Sequence (Hour 3): validate -> replay check -> duplicate candidates -> AI (Graft B) -> priority
// -> one transaction (report, first status event, duplicate link). The resident gets a tracking
// code whether or not the AI analysis completed.
export async function submitReport(raw: unknown, residentId: string): Promise<SubmitResult> {
  assertResidentId(residentId);
  const validation = validateReportInput(raw);
  if (!validation.ok) return { ok: false, reason: "validation", fieldErrors: validation.fieldErrors };
  const input = validation.value;
  const clientRequestId = clientRequestIdFor(residentId, input.requestId);

  try {
    const prisma = getPrisma();

    // A repeat of a stored request (form resend, or the Graft SDK's one automatic resend) returns
    // the stored report without calling the AI service again.
    const stored = await prisma.complaint.findUnique({ where: { clientRequestId }, select: residentSelect });
    if (stored) return { ok: true, report: toView(stored), replayed: true };

    const analysisStarted = new Date();
    const candidates = await findDuplicateCandidates(input.category, analysisStarted);
    const analysis = await analyzeReport(input, candidates);
    let duplicateOfId = analysis.ok ? analysis.duplicateOf : null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const now = new Date();
      try {
        const row = await prisma.$transaction(async (tx) => {
          const created = await tx.complaint.create({
            data: {
              trackingCode: generateTrackingCode(),
              clientRequestId,
              title: input.title,
              description: input.description,
              category: input.category,
              status: "OPEN", // shown to residents as "Reported"
              ...analysisFields(analysis, input.category, now),
              address: input.address,
              duplicateOfId,
              createdAt: now,
              statusEvents: {
                create: { fromStatus: null, toStatus: "OPEN", actor: "resident", createdAt: now },
              },
            },
            select: residentSelect,
          });
          if (duplicateOfId) {
            // Same transaction as the create: a replayed or rolled-back submission can never
            // count twice. Priority is recomputed with the new support count (ARCHITECTURE.md 4.4).
            const canonical = await tx.complaint.update({
              where: { id: duplicateOfId },
              data: { supportCount: { increment: 1 } },
              select: { severity: true, category: true, supportCount: true, createdAt: true },
            });
            const daysOpen = Math.max(0, Math.floor((now.getTime() - canonical.createdAt.getTime()) / DAY_MS));
            await tx.complaint.update({
              where: { id: duplicateOfId },
              data: {
                priorityScore: computePriorityScore(canonical.severity, canonical.category, canonical.supportCount, daysOpen),
              },
            });
          }
          return created;
        });
        return { ok: true, report: toView(row), replayed: false };
      } catch (error) {
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
        if (duplicateOfId && (code === "P2003" || code === "P2025")) {
          // The canonical report vanished after it was matched: keep the resident's report and
          // drop the link rather than lose the submission.
          duplicateOfId = null;
          continue;
        }
        if (code !== "P2002") throw error;
        // Unique violation. Same clientRequestId: a concurrent identical request won the race,
        // so return its report (this transaction rolled back, so no support count changed).
        const existing = await prisma.complaint.findUnique({ where: { clientRequestId }, select: residentSelect });
        if (existing) return { ok: true, report: toView(existing), replayed: true };
        // Otherwise a tracking-code collision (2^-128 odds): try again with a new code.
      }
    }
    throw new Error("could not allocate a unique tracking code");
  } catch (error) {
    logDbError("submitReport", error);
    return { ok: false, reason: "unavailable", message: UNAVAILABLE_MESSAGE };
  }
}

// ---------------------------------------------------------------------------------------------
// Queries

export async function listResidentReports(residentId: string, options: { openOnly?: boolean } = {}): Promise<ListResult> {
  assertResidentId(residentId);
  try {
    const rows = await getPrisma().complaint.findMany({
      where: {
        clientRequestId: { startsWith: `${residentId}:` },
        ...(options.openOnly ? { status: { in: ["OPEN", "IN_PROGRESS"] } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: residentSelect,
    });
    return { ok: true, reports: rows.map(toView) };
  } catch (error) {
    logDbError("listResidentReports", error);
    return { ok: false, message: UNAVAILABLE_MESSAGE };
  }
}
