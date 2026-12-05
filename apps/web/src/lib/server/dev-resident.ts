import "server-only";

// DEVELOPMENT-ONLY RESIDENT IDENTITY. Not authentication.
//
// CivicSignal has no resident accounts (ARCHITECTURE.md 5: residents are anonymous and hold a
// tracking code). Until a per-browser identity exists, every report sent from this web app is
// grouped under this one fixed id, so "Your reports" shows every report submitted through the
// site, from anyone. Reports are NOT isolated between people. The id is stored as the prefix of
// Complaint.clientRequestId ("dev-resident:<uuid>"); it is never sent to the browser.
export const DEV_RESIDENT_ID = "dev-resident";
