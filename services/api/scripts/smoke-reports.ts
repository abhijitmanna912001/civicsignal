// Smoke test for src/reports.ts against the local PostgreSQL database.
// Run from services/api:  node scripts/smoke-reports.ts
// Needs the local database and the Python AI Gateway (ws://localhost:4101/ws, Graft B).
// Uses its own resident ids ("smoke-test*") and deletes only rows under those ids.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { getPrisma } from "../src/db.ts";
import { listResidentReports, submitReport } from "../src/reports.ts";

process.loadEnvFile(".env"); // DATABASE_URL; never printed

const RESIDENT = "smoke-test";
const OTHER_RESIDENT = "smoke-test-other";
let passed = 0;
function ok(label: string) {
  passed++;
  console.log(`[OK] ${label}`);
}

async function main() {
  const prisma = getPrisma();
  await removeSmokeRows(); // leftovers from an interrupted run would break the isolation check

  // 1. Invalid submissions are rejected with field errors and write nothing.
  const before = await prisma.complaint.count();
  const empty = await submitReport({}, RESIDENT);
  assert.equal(empty.ok, false);
  assert.ok(!empty.ok && empty.reason === "validation");
  assert.deepEqual(Object.keys(empty.fieldErrors).sort(), ["address", "category", "description", "requestId", "title"]);
  ok("empty input -> validation errors on all five fields");

  const bad = await submitReport(
    { category: "VOLCANO", title: "   ", description: "x".repeat(2001), address: "Main St", requestId: randomUUID() },
    RESIDENT,
  );
  assert.ok(!bad.ok && bad.reason === "validation");
  assert.deepEqual(Object.keys(bad.fieldErrors).sort(), ["category", "description", "title"]);
  ok("bad category, blank title, 2001-char description -> rejected (not truncated)");

  const notObject = await submitReport("drop table", RESIDENT);
  assert.ok(!notObject.ok && notObject.reason === "validation");
  ok("non-object payload -> validation errors");
  assert.equal(await prisma.complaint.count(), before);
  ok("no rows written by invalid submissions");

  // 2. A valid submission persists the report and its first status event.
  const requestId = randomUUID();
  const input = {
    category: "POTHOLE",
    title: "  Smoke test pothole  ",
    description: "Deep pothole created by the smoke test.",
    address: "1 Test Street",
    requestId,
  };
  const created = await submitReport(input, RESIDENT);
  assert.ok(created.ok && !created.replayed);
  const report = created.report;
  assert.match(report.trackingCode, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(report.status, "OPEN");
  assert.equal(report.title, "Smoke test pothole");
  assert.equal(report.timeline.length, 1);
  assert.equal(report.timeline[0].label, "Reported");
  // AI analysis through Graft B: "Deep" -> severity 4 (CivicSpike.severity), "pothole" -> POTHOLE.
  assert.equal(report.analysisStatus, "COMPLETE");
  assert.equal(report.severityAssessed, true);
  assert.equal(report.severity, 4);
  assert.equal(report.aiCategory, "POTHOLE");
  assert.equal(report.aiSummary, "POTHOLE (severity 4/5): Smoke test pothole. Deep pothole created by the smoke test.");
  ok(`valid submission -> tracking code ${report.trackingCode.length} chars, status OPEN, timeline [Reported], AI COMPLETE severity 4`);

  const row = await prisma.complaint.findUnique({
    where: { trackingCode: report.trackingCode },
    include: { statusEvents: true },
  });
  assert.ok(row);
  assert.equal(row.category, "POTHOLE");
  assert.equal(row.address, "1 Test Street");
  assert.equal(row.priorityScore, 4 * 20 + 1 * 5 + 0 + 10);
  assert.equal(row.aiSource, "HEURISTIC");
  assert.ok(row.analyzedAt);
  assert.equal(row.statusEvents.length, 1);
  assert.equal(row.statusEvents[0].fromStatus, null);
  assert.equal(row.statusEvents[0].toStatus, "OPEN");
  assert.equal(row.statusEvents[0].actor, "resident");
  assert.equal(row.reporterName, null);
  ok("row in PostgreSQL: category, address, priorityScore 95, aiSource HEURISTIC, one StatusEvent (null -> OPEN, actor resident)");

  // 3. Resubmitting the same requestId returns the same report (idempotent), no duplicate row.
  const replay = await submitReport(input, RESIDENT);
  assert.ok(replay.ok && replay.replayed);
  assert.equal(replay.report.trackingCode, report.trackingCode);
  assert.equal(await prisma.complaint.count({ where: { clientRequestId: { startsWith: `${RESIDENT}:` } } }), 1);
  ok("same requestId resubmitted -> same tracking code, still one row");

  // 4. Listing returns the resident's reports only, without private fields.
  const other = await submitReport({ ...input, title: "Other resident report", requestId: randomUUID() }, OTHER_RESIDENT);
  assert.ok(other.ok);
  const list = await listResidentReports(RESIDENT);
  assert.ok(list.ok);
  assert.deepEqual(list.reports.map((r) => r.trackingCode), [report.trackingCode]);
  assert.ok(!("reporterName" in list.reports[0]) && !("reporterContact" in list.reports[0]));
  ok("listResidentReports -> only this resident's report; no reporter fields in the view");

  // 5. openOnly excludes resolved reports.
  await prisma.complaint.update({ where: { trackingCode: report.trackingCode }, data: { status: "RESOLVED" } });
  const open = await listResidentReports(RESIDENT, { openOnly: true });
  assert.ok(open.ok && open.reports.length === 0);
  const all = await listResidentReports(RESIDENT);
  assert.ok(all.ok && all.reports.length === 1 && all.reports[0].status === "RESOLVED");
  ok("openOnly filter hides a RESOLVED report; full list still shows it");
}

// Every smoke resident id starts with "smoke-test" (smoke-test, smoke-test-other, ...).
async function removeSmokeRows() {
  const { count } = await getPrisma().complaint.deleteMany({ where: { clientRequestId: { startsWith: "smoke-test" } } });
  return count;
}

async function cleanup() {
  console.log(`cleanup: deleted ${await removeSmokeRows()} smoke-test row(s) (status events cascade)`);
  await getPrisma().$disconnect();
  // The Graft B WebSocket keeps the process alive otherwise (Graftcode docs).
  process.exit(process.exitCode ?? 0);
}

main()
  .then(() => console.log(`${passed} checks passed`))
  .catch((error) => {
    console.error("[FAIL]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(cleanup);
