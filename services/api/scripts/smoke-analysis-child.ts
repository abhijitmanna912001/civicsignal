// Child process for smoke-analysis.ts: submits one report with the environment it was given
// (for example AI_GATEWAY_WS pointing at a closed or silent port) and prints the result.
// GraftConfig is per process, so each AI failure mode needs its own process.
import { randomUUID } from "node:crypto";

process.loadEnvFile(".env"); // DATABASE_URL; never printed
const { submitReport } = await import("../src/reports.ts");

const tag = process.argv[2] ?? randomUUID().slice(0, 8);
const result = await submitReport(
  {
    category: "DRAINAGE",
    title: `Blocked drain smoke-${tag}`,
    description: "Deep standing water over a blocked drain",
    address: `7 Gutter Lane smoke-${tag}`,
    requestId: randomUUID(),
  },
  "smoke-test-ai-down",
);
process.stdout.write(`\nRESULT=${JSON.stringify(result)}\n`);
process.exit(0);
