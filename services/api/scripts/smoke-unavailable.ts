// Checks that a database outage produces a clean "unavailable" result (no thrown error, no
// connection details). Points at a closed local port; never touches the real database.
// Run from services/api:  node scripts/smoke-unavailable.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.DATABASE_URL = "postgresql://nobody:nothing@127.0.0.1:1/none";
const { listResidentReports, submitReport } = await import("../src/reports.ts");

const submitted = await submitReport(
  { category: "OTHER", title: "t", description: "d", address: "a", requestId: randomUUID() },
  "smoke-test",
);
assert.ok(!submitted.ok && submitted.reason === "unavailable");
assert.ok(!submitted.message.includes("127.0.0.1") && !submitted.message.includes("nobody"));
console.log("[OK] submitReport with database down -> unavailable:", JSON.stringify(submitted.message));

const listed = await listResidentReports("smoke-test");
assert.ok(!listed.ok);
console.log("[OK] listResidentReports with database down -> unavailable");
process.exit(0);
