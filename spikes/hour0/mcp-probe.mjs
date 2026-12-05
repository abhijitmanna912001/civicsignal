// Hour 0 spike: standard MCP streamable-HTTP probe (initialize, tools/list, tools/call).
// This speaks the MCP protocol; it is not a Graftcode API.
//
// Verify the public Gateway (exit 1 on any failure):
//   node mcp-probe.mjs http://localhost:4001/mcp
// Ad-hoc call (prints the raw response, no checks):
//   node mcp-probe.mjs <url> <toolName> [jsonArgs]
const [url, toolName, rawArgs] = process.argv.slice(2);
const H = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
const EXPECTED_TOOLS = ["analyze", "ping"];
const FIELD_TYPES = {
  success: "boolean",
  category: "string",
  severity: "number",
  summary: "string",
  priority: "number",
  duplicateScore: "number",
  error: "string",
};

async function rpc(body, session) {
  const r = await fetch(url, {
    method: "POST",
    headers: session ? { ...H, "Mcp-Session-Id": session } : H,
    body: JSON.stringify(body),
  });
  const text = await r.text();
  const data = text.split("\n").find((l) => l.startsWith("data:"))?.slice(5) ?? text;
  return { status: r.status, session: r.headers.get("mcp-session-id") ?? session, json: data ? JSON.parse(data) : null };
}

const init = await rpc({
  jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "hour0-probe", version: "0" } },
});
await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, init.session);

let nextId = 10;
async function callTool(name, args) {
  return rpc({ jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } }, init.session);
}

if (toolName) {
  const args = rawArgs ? JSON.parse(rawArgs) : {};
  const call = await callTool(toolName, args);
  console.log(`tools/call ${toolName} ${JSON.stringify(args)} -> HTTP ${call.status}`, JSON.stringify(call.json));
  process.exit(0);
}

let failed = 0;
function check(label, fn) {
  try {
    const detail = fn();
    console.log(`[PASS] ${label}${detail ? ` -> ${detail}` : ""}`);
  } catch (err) {
    failed++;
    console.log(`[FAIL] ${label}: ${err.message}`);
  }
}

// The Gateway returns a string result as structuredContent.value. Anything else (for example
// content[0].text = "<unsupported value>") is a failure.
function stringResult(call) {
  if (call.json?.error) throw new Error(`JSON-RPC error ${JSON.stringify(call.json.error)}`);
  const value = call.json?.result?.structuredContent?.value;
  if (typeof value !== "string") {
    throw new Error(`expected a string result, got ${JSON.stringify(call.json?.result ?? call.json)}`);
  }
  return value;
}

function parseAnalyze(raw) {
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    throw new Error(`analyze returned malformed JSON: ${JSON.stringify(raw)}`);
  }
  if (result === null || typeof result !== "object" || Array.isArray(result)) {
    throw new Error(`analyze JSON is not an object: ${raw}`);
  }
  const keys = Object.keys(result).sort().join(",");
  const expected = Object.keys(FIELD_TYPES).sort().join(",");
  if (keys !== expected) throw new Error(`fields ${keys}, expected ${expected}`);
  for (const [field, type] of Object.entries(FIELD_TYPES)) {
    if (typeof result[field] !== type) throw new Error(`${field} is ${typeof result[field]}, expected ${type}`);
  }
  return result;
}

const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, init.session);
const tools = (list.json?.result?.tools ?? []).map((t) => t.name).sort();
check("tools/list exposes only ping and analyze", () => {
  if (tools.join(",") !== EXPECTED_TOOLS.join(",")) throw new Error(`got ${JSON.stringify(tools)}`);
  return JSON.stringify(tools);
});

const ping = await callTool("ping", {});
check("ping returns the health string", () => {
  const value = stringResult(ping);
  if (value !== "civicsignal-node-receiver:ok") throw new Error(`got ${JSON.stringify(value)}`);
  return value;
});

const ok = await callTool("analyze", { text: "Large pothole on Main Street causing traffic problems" });
check("analyze(valid) returns a JSON string with seven typed fields", () => {
  const raw = stringResult(ok);
  const r = parseAnalyze(raw);
  if (r.success !== true || r.category !== "POTHOLE" || r.severity !== 2 || r.priority !== 55 || r.error !== "") {
    throw new Error(`unexpected values ${raw}`);
  }
  return raw;
});

const empty = await callTool("analyze", { text: "" });
check('analyze("") returns a JSON validation failure', () => {
  const raw = stringResult(empty);
  const r = parseAnalyze(raw);
  if (r.success !== false || r.error !== "text must not be empty" || r.priority !== 0) {
    throw new Error(`unexpected values ${raw}`);
  }
  return raw;
});

check("malformed JSON is rejected by the parser (self-test)", () => {
  try {
    parseAnalyze("{not json");
  } catch (err) {
    return err.message;
  }
  throw new Error("parseAnalyze accepted malformed JSON");
});

console.log(failed ? `${failed} check(s) failed` : "All MCP checks passed");
process.exit(failed ? 1 : 0);
