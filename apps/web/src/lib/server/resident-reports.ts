import "server-only";

import { connection } from "next/server";

import { DEV_RESIDENT_ID } from "./dev-resident";
import { listResidentReportsViaGraft } from "./public-api";

// Read per request (never prerendered at build time): the database, reached through the
// PublicApi Receiver (Graft A), is the source of truth.
export async function getMyReports(options: { openOnly?: boolean } = {}) {
  await connection();
  return listResidentReportsViaGraft(DEV_RESIDENT_ID, options);
}
