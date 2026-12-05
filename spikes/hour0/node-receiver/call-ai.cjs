// Hour 0 spike: Node (Caller) -> Python Gateway (Receiver) via the generated Graft.
// Run: node call-ai.cjs   (Python Gateway must be running on ws://localhost:4101/ws)
const { CivicSpike, GraftConfig } = require("@graft/pypi-civic-spike");

// Must be set before the first Graft method invocation (config is cached on first call).
GraftConfig.host = "ws://localhost:4101/ws";
GraftConfig.stateless = true;

const REPORT = "Large pothole on Main Street causing traffic problems";
const SIM_A = "Large pothole on Main Street";
const SIM_B = "Road has a large hole";

async function run(label, fn) {
  const started = Date.now();
  const result = await fn();
  console.log(`[OK] ${label} -> ${JSON.stringify(result)} (${typeof result}, ${Date.now() - started} ms)`);
  return result;
}

async function main() {
  console.log(`Graft host: ${GraftConfig.host} (stateless=${GraftConfig.stateless})`);

  await run(`classify(${JSON.stringify(REPORT)})`, () => CivicSpike.classify(REPORT));
  await run(`severity(${JSON.stringify(REPORT)})`, () => CivicSpike.severity(REPORT));
  await run(`similarity(${JSON.stringify(SIM_A)}, ${JSON.stringify(SIM_B)})`, () =>
    CivicSpike.similarity(SIM_A, SIM_B),
  );

  console.log("All three calls succeeded.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[FAIL] Graft call failed:");
    console.error(err && err.stack ? err.stack : err);
    process.exit(1); // exit explicitly, otherwise the WebSocket keeps the process alive
  });
