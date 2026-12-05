// Hour 0 spike: load the Node Receiver directly (not via gg) and assert both methods.
// Run: node test-receiver.cjs   (Python Gateway must be running on ws://localhost:4101/ws)
// analyze() must return a JSON string with exactly the seven result fields.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { PublicSpike } = require("./index.js");

const FIELD_TYPES = {
  success: "boolean",
  category: "string",
  severity: "number",
  summary: "string",
  priority: "number",
  duplicateScore: "number",
  error: "string",
};

// Fails if analyze() returned anything but a JSON string with all seven typed fields.
function parseResult(raw) {
  assert.equal(typeof raw, "string", `analyze() must return a string, got ${typeof raw}`);
  const result = JSON.parse(raw);
  assert.deepEqual(Object.keys(result).sort(), Object.keys(FIELD_TYPES).sort());
  for (const [field, type] of Object.entries(FIELD_TYPES)) {
    assert.equal(typeof result[field], type, `${field} must be ${type}`);
  }
  return result;
}

function expectFailure(result, error) {
  assert.deepEqual(result, {
    success: false, category: "", severity: 0, summary: "", priority: 0, duplicateScore: 0, error,
  });
}

const POTHOLE = "Large pothole on Main Street causing traffic problems";

const cases = [
  ["ping()", async () => {
    const r = PublicSpike.ping();
    assert.equal(r, "civicsignal-node-receiver:ok");
    return r;
  }],
  [`analyze(${JSON.stringify(POTHOLE)})`, async () => {
    const raw = await PublicSpike.analyze(POTHOLE);
    const r = parseResult(raw);
    assert.equal(r.success, true);
    assert.equal(r.category, "POTHOLE");
    assert.equal(r.severity, 2);
    assert.equal(r.priority, 55); // 2*20 + 1*5 + 0*2 + 10
    assert.equal(r.summary, `POTHOLE (severity 2/5): ${POTHOLE}`);
    assert.ok(r.duplicateScore > 0 && r.duplicateScore <= 1);
    assert.equal(r.error, "");
    return raw;
  }],
  ['analyze("Deep pothole near school")', async () => {
    const raw = await PublicSpike.analyze("Deep pothole near school");
    const r = parseResult(raw);
    assert.equal(r.success, true);
    assert.equal(r.severity, 4);
    assert.equal(r.priority, 95); // 4*20 + 1*5 + 0*2 + 10
    return raw;
  }],
  ['analyze("")', async () => {
    const raw = await PublicSpike.analyze("");
    expectFailure(parseResult(raw), "text must not be empty");
    return raw;
  }],
  ['analyze("   ")', async () => {
    const raw = await PublicSpike.analyze("   ");
    expectFailure(parseResult(raw), "text must not be empty");
    return raw;
  }],
  ["analyze(42)", async () => {
    const raw = await PublicSpike.analyze(42);
    expectFailure(parseResult(raw), "text must be a string");
    return raw;
  }],
  ['analyze("x".repeat(2001))', async () => {
    const raw = await PublicSpike.analyze("x".repeat(2001));
    expectFailure(parseResult(raw), "text must be at most 2000 characters");
    return raw;
  }],
  ['analyze("x".repeat(2000)) (boundary: accepted)', async () => {
    const raw = await PublicSpike.analyze("x".repeat(2000));
    assert.equal(parseResult(raw).success, true);
    return raw.slice(0, 60) + "...";
  }],
  ["analyze() with AI Gateway unreachable (child process, closed port)", async () => {
    // GraftConfig is per process, so use a child with AI_GATEWAY_WS pointing at a closed port.
    const child = spawnSync(process.execPath, ["-e",
      'require("./index.js").PublicSpike.analyze("pothole").then((r) => { process.stdout.write("\\nRESULT=" + r + "\\n"); process.exit(0); })'],
      { cwd: __dirname, env: { ...process.env, AI_GATEWAY_WS: "ws://localhost:4199/ws" }, encoding: "utf8", timeout: 60000 });
    const line = child.stdout.split("\n").find((l) => l.startsWith("RESULT="));
    assert.ok(line, `child produced no result (status ${child.status})`);
    const raw = line.slice("RESULT=".length);
    expectFailure(parseResult(raw), "AI service unavailable");
    return raw;
  }],
];

(async () => {
  let failed = 0;
  for (const [label, fn] of cases) {
    try {
      console.log(`[PASS] ${label} -> ${await fn()}`);
    } catch (err) {
      failed++;
      console.log(`[FAIL] ${label}: ${err.message}`);
    }
  }
  console.log(failed ? `${failed} of ${cases.length} failed` : `All ${cases.length} passed`);
  process.exit(failed ? 1 : 0);
})();
