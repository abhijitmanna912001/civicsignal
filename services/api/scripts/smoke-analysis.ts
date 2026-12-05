// Smoke test for the AI analysis step (src/analysis.ts) and its use in submitReport.
// Run from services/api:  node scripts/smoke-analysis.ts
// Needs the local database and the Python AI Gateway (ws://localhost:4101/ws, Graft B).
// Rows are created under "smoke-test*" resident ids with unique addresses and are deleted at the end.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";

import { analyzeReport, buildSummary, DUPLICATE_THRESHOLD, normalizeForSimilarity } from "../src/analysis.ts";
import { getPrisma } from "../src/db.ts";
import { computePriorityScore, submitReport, type SubmitResult } from "../src/reports.ts";

process.loadEnvFile(".env"); // DATABASE_URL; never printed

const RESIDENT = "smoke-test-analysis";
const tag = randomUUID().slice(0, 8); // keeps addresses unique, so real reports never match
let passed = 0;
function ok(label: string) {
  passed++;
  console.log(`[OK] ${label}`);
}

function report(over: Partial<Record<"category" | "title" | "description" | "address", string>> = {}) {
  return {
    category: "POTHOLE",
    title: `Pothole smoke-${tag}`,
    description: "Deep pothole in the left lane near the school",
    address: `21 Smoke Avenue smoke-${tag}`,
    requestId: randomUUID(),
    ...over,
  };
}

function runChild(env: Record<string, string>): Promise<{ result: SubmitResult; ms: number }> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/smoke-analysis-child.ts", tag], {
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const kill = setTimeout(() => child.kill("SIGKILL"), 60_000);
    child.on("exit", () => {
      clearTimeout(kill);
      const line = out.split("\n").find((l) => l.startsWith("RESULT="));
      if (!line) return reject(new Error("child produced no result"));
      resolve({ result: JSON.parse(line.slice("RESULT=".length)), ms: Date.now() - started });
    });
  });
}

async function main() {
  const prisma = getPrisma();

  // 1. Pure helpers.
  assert.equal(normalizeForSimilarity("Main St., NEAR  the bus-stop!"), "main st near the bus stop");
  assert.equal(buildSummary("POTHOLE", 4, "x".repeat(200)), `POTHOLE (severity 4/5): ${"x".repeat(120)}`);
  assert.equal(computePriorityScore(4, "WATER_LEAK", 3, 2), 4 * 20 + 3 * 5 + 2 * 2 + 15);
  ok("normalisation, summary template (120 chars), priority formula ARCHITECTURE.md 4.4");

  // 2. Classification, severity, summary through Graft B (Python CivicSpike).
  const deep = await analyzeReport({ category: "POTHOLE", title: "Deep pothole", description: "On Main Street", address: "Main St" }, []);
  assert.ok(deep.ok);
  assert.equal(deep.aiCategory, "POTHOLE");
  assert.equal(deep.severity, 4);
  assert.equal(deep.summary, "POTHOLE (severity 4/5): Deep pothole. On Main Street");
  assert.equal(deep.duplicateOf, null);
  const garbage = await analyzeReport({ category: "GARBAGE", title: "Overflowing trash", description: "Bins full", address: "Park Ave" }, []);
  assert.ok(garbage.ok && garbage.aiCategory === "GARBAGE" && garbage.severity === 2);
  const other = await analyzeReport({ category: "STREETLIGHT", title: "Lamp out", description: "Dark corner", address: "Elm Rd" }, []);
  assert.ok(other.ok && other.aiCategory === "OTHER");
  ok("classify: POTHOLE / GARBAGE / OTHER; severity: 4 for 'deep', else 2; summary from template");

  // 3. Similarity scoring: identical text and address score 1.0; unrelated scores below threshold.
  const base = { category: "POTHOLE" as const, title: "Deep pothole", description: "Near the school", address: "12 Oak Road" };
  const scored = await analyzeReport(base, [
    { id: "same", category: "POTHOLE", title: "Deep pothole", description: "Near the school", address: "12 Oak Road" },
    { id: "unrelated", category: "POTHOLE", title: "Cracked pavement", description: "By the river", address: "99 Pine Street" },
  ]);
  assert.ok(scored.ok);
  assert.deepEqual(scored.bestMatch, { id: "same", score: 1 });
  assert.equal(scored.duplicateOf, "same");
  const unrelatedOnly = await analyzeReport(base, [
    { id: "unrelated", category: "POTHOLE", title: "Cracked pavement", description: "By the river", address: "99 Pine Street" },
  ]);
  assert.ok(unrelatedOnly.ok && unrelatedOnly.bestMatch && unrelatedOnly.bestMatch.score < DUPLICATE_THRESHOLD);
  assert.equal(unrelatedOnly.duplicateOf, null);
  ok(`similarity: identical -> 1.0 (duplicate); unrelated -> ${unrelatedOnly.bestMatch.score} (< ${DUPLICATE_THRESHOLD})`);

  // 4. Duplicate detection end to end: second report at the same place links to the first,
  //    the canonical support count and priority go up once, a resend changes nothing.
  const first = await submitReport(report(), RESIDENT);
  assert.ok(first.ok && first.report.analysisStatus === "COMPLETE" && !first.report.linkedToExisting);
  const dupInput = report({ title: `Pothole smoke-${tag} still there`, description: "Deep pothole in the left lane near the school, getting worse" });
  const dup = await submitReport(dupInput, RESIDENT);
  assert.ok(dup.ok && dup.report.linkedToExisting && dup.report.trackingCode !== first.report.trackingCode);
  const resend = await submitReport(dupInput, RESIDENT);
  assert.ok(resend.ok && resend.replayed && resend.report.trackingCode === dup.report.trackingCode);
  const canonical = await prisma.complaint.findUniqueOrThrow({ where: { trackingCode: first.report.trackingCode } });
  const dupRow = await prisma.complaint.findUniqueOrThrow({ where: { trackingCode: dup.report.trackingCode } });
  assert.equal(canonical.supportCount, 2);
  assert.equal(canonical.priorityScore, computePriorityScore(4, "POTHOLE", 2, 0));
  assert.equal(dupRow.duplicateOfId, canonical.id);
  assert.equal(dupRow.supportCount, 1);
  ok(`duplicate linked; canonical supportCount 2, priority ${canonical.priorityScore}; resend replayed without a second increment`);

  // 5. A different place is not a duplicate.
  const elsewhere = await submitReport(report({ address: `400 Distant Boulevard smoke-${tag}x` }), RESIDENT);
  assert.ok(elsewhere.ok && !elsewhere.report.linkedToExisting);
  ok("same text at a different address -> not linked");

  // 6. AI service unavailable (closed port): the report is still stored, marked FAILED, nothing invented.
  const down = await runChild({ AI_GATEWAY_WS: "ws://localhost:4199/ws" });
  assert.ok(down.result.ok, "report must be stored when AI is down");
  const downView = down.result.report;
  assert.equal(downView.analysisStatus, "FAILED");
  assert.equal(downView.severityAssessed, false);
  assert.equal(downView.aiCategory, null);
  assert.equal(downView.aiSummary, null);
  assert.equal(downView.category, "DRAINAGE"); // the resident's choice is kept
  const downRow = await prisma.complaint.findUniqueOrThrow({ where: { trackingCode: downView.trackingCode } });
  assert.equal(downRow.aiSource, null);
  assert.ok(downRow.analyzedAt);
  ok(`AI Gateway closed -> report stored, analysisStatus FAILED, no AI category/severity/summary (${down.ms} ms)`);

  // 7. AI service hangs (accepts the connection, never answers): bounded by AI_TIMEOUT_MS.
  const silent = createServer(() => {}).listen(0, "127.0.0.1");
  await new Promise((r) => silent.once("listening", r));
  const port = (silent.address() as { port: number }).port;
  const hang = await runChild({ AI_GATEWAY_WS: `ws://127.0.0.1:${port}/ws`, AI_TIMEOUT_MS: "2000" });
  silent.close();
  assert.ok(hang.result.ok && hang.result.report.analysisStatus === "FAILED");
  assert.ok(hang.ms < 30_000, `took ${hang.ms} ms`);
  ok(`AI Gateway silent -> timed out, report stored as FAILED (${hang.ms} ms incl. process start)`);
}

async function cleanup() {
  const { count } = await getPrisma().complaint.deleteMany({ where: { clientRequestId: { startsWith: "smoke-test" } } });
  console.log(`cleanup: deleted ${count} smoke-test row(s)`);
  await getPrisma().$disconnect();
  process.exit(process.exitCode ?? 0); // Graft B keeps a WebSocket open otherwise
}

main()
  .then(() => console.log(`${passed} checks passed`))
  .catch((error) => {
    console.error("[FAIL]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(cleanup);
