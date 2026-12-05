# CivicSignal Implementation Plan

Read `docs/ARCHITECTURE.md` first. Rule for this plan: **no application code until Gate 0
(integration proof) passes.** Gate 1 (compatibility spikes) must pass, or its fallback must be
chosen, before the matching feature work starts.

## Priorities

**P0:** resident complaint submission; AI classification and severity; duplicate detection;
admin dashboard; priority sorting; complaint status updates; resident tracking.
**P1:** MCP assistant (smoke-tested in Hour 0, real tools in Hour 4); photo classification;
analytics; map visualisation.
Anything else is out of scope.

## Ports

| Process | `--port` (WS + Vision + MCP) | `--httpPort` |
|---|---|---|
| gg#1 public (`PublicApi`) | 4001 | 4011 |
| gg#2 admin (`AdminApi`) | 4002 | 4012 |
| gg#3 mcp (`McpTools`) | 4003 | 4013 |
| gg#4 ai (`CivicAI`) | 4101 | 4111 |
| Next.js | 3000 | |
| Postgres | 5432 | |

## Gate 0: Hour 0 integration proof

Goal: prove, with real generated install commands, that
`caller (Node, stands in for Next.js) -> Graft A -> Node Receiver -> Graft B -> Python Receiver`
works, that MCP answers, and that `--types` isolates the admin surface.
Everything lives in `spikes/hour0/`. Tools and logs live outside the repo.

Pass criteria (all must hold):
1. `gg --help` runs; version recorded.
2. Python and Node Receivers appear in Vision with only the intended methods.
3. Graft B (npm, from the Python Gateway) installs using the command printed by that Gateway.
4. The Node Receiver calls Python through Graft B.
5. Graft A (npm, from the Node Gateway) installs using the command printed by that Gateway.
6. The caller script prints the value computed by Python, via Node.
7. `tools/list` on the public Gateway lists no admin method; the public Graft has no
   `AdminSpike` export.
8. The project key stabilises the install command across a Gateway restart.
9. `docs/INTEGRATION_PROOF.md` records versions, commands, outputs and quirks.

### Hour 0 commands

Preconditions: network allows `grft.dev` (installer, Graftcode Engine, registry) in addition to
npm/PyPI. Verified blocked in the current sandbox. `GC_PROJECT_KEY` is created by the human in
https://portal.graftcode.com and is never pasted into chat, files or git.

```bash
# 0. Preflight and layout
node -v && npm -v && python3 --version && dpkg --version | head -1 && uname -m
export H0="$(git rev-parse --show-toplevel)/spikes/hour0"
export TOOLS="${TMPDIR:-/tmp}/civicsignal-hour0-tools"   # outside the repo
mkdir -p "$H0"/{py-receiver,node-receiver,caller,logs} "$TOOLS"
```

```bash
# 1. Install the Gateway CLI (docs: https://docs.graftcode.com/how-to-guides/run-gateway-locally)
cd "$TOOLS"
curl -fsSL https://grft.dev/get/gg -o install-gg.sh
sed -n '1,80p' install-gg.sh          # read the installer before running it
sh install-gg.sh                      # docs pattern: produces gg.deb in the cwd
dpkg -i gg.deb && rm gg.deb
gg --help | head -50                  # record the version/flags in INTEGRATION_PROOF.md
```

```bash
# 2. Python Receiver (primitives only: str, int, float)
cat > "$H0/py-receiver/pyproject.toml" <<'EOF'
[project]
name = "civic-spike"
version = "1.0.0"
requires-python = ">=3.8"
description = "Hour 0 Python receiver"
EOF
cat > "$H0/py-receiver/civic_spike.py" <<'EOF'
class CivicSpike:
    @staticmethod
    def classify(text: str) -> str:
        t = text.lower()
        if "pothole" in t:
            return "POTHOLE"
        if "garbage" in t or "trash" in t:
            return "GARBAGE"
        return "OTHER"

    @staticmethod
    def severity(text: str) -> int:
        return 4 if "deep" in text.lower() else 2

    @staticmethod
    def similarity(a: str, b: str) -> float:
        ta, tb = set(a.lower().split()), set(b.lower().split())
        return len(ta & tb) / len(ta | tb) if (ta | tb) else 0.0
EOF
nohup gg "$H0/py-receiver" --port 4101 --httpPort 4111 > "$H0/logs/py.log" 2>&1 &
sleep 8; cat "$H0/logs/py.log"        # look for publication success and package coordinates
curl -s -o /dev/null -w "vision %{http_code}\n" http://localhost:4101/GV
curl -s -o /dev/null -w "status %{http_code}\n" http://localhost:4101/status
```

```bash
# 3. Get the REAL npm install command for the Python Graft.
#    Source of truth: Vision http://localhost:4101/GV (pick npm) or the gateway log above.
#    I run exactly the command shown there; I do not construct it.
grep -iE "npm|registry|install|graft" "$H0/logs/py.log" | head -20
#    If the log does not print it, open /GV in headless Chromium and read the npm tab.
```

```bash
# 4. Node Receiver that calls Python through Graft B (the backend-to-backend hop)
cd "$H0/node-receiver"
npm init -y >/dev/null
<PYTHON_GRAFT_NPM_INSTALL_COMMAND_FROM_VISION>          # placeholder: filled from step 3
node -e "console.log(Object.keys(require('<PYTHON_GRAFT_PACKAGE>')))"   # discover real export names
cat > index.js <<'EOF'
// Class/method names below are placeholders until the export check above confirms them.
const { GraftConfig, CivicSpike } = require("<PYTHON_GRAFT_PACKAGE>");
GraftConfig.host = process.env.AI_GATEWAY_WS || "ws://localhost:4101/ws";

class PublicSpike {
  static ping(name) { return "node-pong:" + name; }
  static async analyze(text) {
    const category = await CivicSpike.classify(text);
    const severity = await CivicSpike.severity(text);
    return category + ":" + severity;
  }
}

class AdminSpike {
  static whoami(serviceKey) {
    if (!process.env.SERVICE_KEY || serviceKey !== process.env.SERVICE_KEY) {
      throw new Error("unauthorized");
    }
    return "admin-ok";
  }
}
module.exports = { PublicSpike, AdminSpike };
EOF
```

```bash
# 5. Host the Node Receiver as two isolated surfaces (public and admin)
export SERVICE_KEY="$(openssl rand -hex 16)"   # spike-only; never written to a file or printed
nohup gg "$H0/node-receiver/index.js" --port 4001 --httpPort 4011 --types PublicSpike \
  > "$H0/logs/node-public.log" 2>&1 &
nohup gg "$H0/node-receiver/index.js" --port 4002 --httpPort 4012 --types AdminSpike \
  > "$H0/logs/node-admin.log" 2>&1 &
sleep 8; tail -n 20 "$H0/logs"/node-*.log
```

```bash
# 6. Caller (stands in for Next.js): install Graft A, call across both hops
cd "$H0/caller"
npm init -y >/dev/null
<NODE_PUBLIC_GRAFT_NPM_INSTALL_COMMAND_FROM_VISION>    # from http://localhost:4001/GV or its log
cat > call.js <<'EOF'
const g = require("<NODE_PUBLIC_GRAFT_PACKAGE>");
g.GraftConfig.host = "ws://localhost:4001/ws";
(async () => {
  console.log(await g.PublicSpike.ping("hour0"));                       // node-pong:hour0
  console.log(await g.PublicSpike.analyze("deep pothole on Main St"));  // POTHOLE:4 via Python
  console.log("AdminSpike exported by public graft:", "AdminSpike" in g); // must be false
  process.exit(0);   // docs: otherwise the client keeps the connection open
})();
EOF
node call.js
```

```bash
# 7. MCP smoke test, then surface isolation. The probe speaks the standard MCP streamable-HTTP
#    protocol (initialize, initialized, tools/list); it is not a Graftcode API. Adjust to what
#    the Gateway actually returns and record it.
cat > "$H0/mcp-probe.mjs" <<'EOF'
const url = process.argv[2];
const H = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
async function rpc(body, session) {
  const r = await fetch(url, { method: "POST", headers: session ? { ...H, "Mcp-Session-Id": session } : H, body: JSON.stringify(body) });
  const text = await r.text();
  const data = text.split("\n").find((l) => l.startsWith("data:"))?.slice(5) ?? text;
  return { session: r.headers.get("mcp-session-id") ?? session, json: data ? JSON.parse(data) : null };
}
const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "hour0-probe", version: "0" } } });
await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, init.session);
const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, init.session);
console.log(url, "tools:", (list.json?.result?.tools ?? []).map((t) => t.name));
EOF
node "$H0/mcp-probe.mjs" http://localhost:4001/mcp   # expect PublicSpike tools only
node "$H0/mcp-probe.mjs" http://localhost:4002/mcp   # expect AdminSpike tools only
```

```bash
# 8. Project key (human step first: create the key at https://portal.graftcode.com)
#    Provide it as env GC_PROJECT_KEY. Restart one Gateway and confirm the install command is
#    unchanged. Never pass --projectKey in a shared shell or commit it.
pkill -f "gg .*py-receiver"; sleep 2
nohup gg "$H0/py-receiver" --port 4101 --httpPort 4111 > "$H0/logs/py-keyed.log" 2>&1 &
sleep 8; grep -iE "npm|registry|install" "$H0/logs/py-keyed.log" | head
```

```bash
# 9. Document, then stop everything
#    Write docs/INTEGRATION_PROOF.md: versions, ports, exact install commands used, outputs of
#    call.js and mcp-probe, anything that differed from the docs.
pkill -f "gg " || true
```

If a step fails, stop, record the exact error in `docs/INTEGRATION_PROOF.md`, check
https://docs.graftcode.com/troubleshooting/troubleshooting, and report before changing approach.

## Gate 1: compatibility spikes (first 45 minutes of Hour 1)

| # | Spike | Pass | Fallback |
|---|---|---|---|
| 1 | Prisma Client query from a module hosted by `gg` (embedded Node 22) | Row read/write works | `pg` driver + SQL migration file |
| 2 | Plain-model params and returns, and arrays of models, Node to Python and Next to Node | Typed objects arrive intact | Flat primitive params or a JSON string |
| 3 | Python plain-class model return + `list[...]` of str | Package generates, call works | Return JSON string; flat primitives |
| 4 | Graft imported in a Next.js **client** component with the documented `next.config` | Page renders a live call | Vite + React SPA for resident UI |
| 5 | Graft imported in the Next.js **server** runtime (Server Action) | Server call succeeds | Small Node admin BFF process calling Graft C |
| 6 | `--types` + `--methods` hide admin from public Graft and `/mcp` | Confirmed (also Hour 0 step 7) | Run gg#1 from a separate module build that omits `AdminApi` |
| 7 | `byte[]` / `Uint8Array` photo round trip (~300 KB) | Python receives intact bytes | Photo via base64 string; or drop photo classification |

## Hour-by-hour (assuming a 10 hour build plus buffer)

| Hour | Work | Done when |
|---|---|---|
| 0 | Gate 0 above | `INTEGRATION_PROOF.md` committed (no secrets) |
| 1 | Gate 1 spikes; Postgres via docker-compose; Prisma schema, migration, seed script | Spike table filled with pass/fallback decisions |
| 2 | Python `CivicAI`: heuristic analyze + duplicate scoring first; LLM call with heuristic fallback | `analyze` and `scoreDuplicates` callable from Node over Graft B |
| 3 | `PublicApi`: submit (AI + dedupe + priority), track; gg#1; resident Graft A in a throwaway script | Submit then track works end to end over Graftcode |
| 4 | `AdminApi` (serviceKey), `McpTools` read-only, gg#2 and gg#3; connect Claude Desktop/Cursor to `/mcp` | Assistant lists the priority queue via MCP (early MCP milestone) |
| 5 | Next.js scaffold, Tailwind, shadcn/ui; resident submit form and tracking page via Graft A | Resident flow works in the browser |
| 6 | Admin login (Server Action, signed cookie); dashboard queue sorted by priority; status updates via Graft C | Admin changes a status; resident tracking shows it |
| 7 | P0 hardening: validation, idempotency, error states, dedupe tuning, realistic seed data, tests for scoring and priority | P0 acceptance checklist green |
| 8 | P1 in order: analytics, map (Leaflet), photo classification, MCP write tool behind flag | Each P1 item independently demoable |
| 9 | README with setup instructions, `.env.example`, `docs/DEMO.md`, secret scan, public repo check | A fresh clone runs from the README |
| 10 | Buffer, demo rehearsal, recording, submission | Demo runs without edits |

## P0 acceptance checklist

- Resident submits a report and receives a tracking code; AI category and severity are shown.
- A second report at the same spot is auto-linked: canonical `supportCount` increases.
- Admin signs in; queue is sorted by `priorityScore`; admin updates a status with a note.
- Resident tracking page reflects the status change and timeline without PII.
- No secret appears in the browser bundle, network tab, git history or logs.
- Public Gateway exposes no admin method (verified in Vision and `/mcp`).

## Submission checklist

- Public GitHub repo; README with architecture summary, prerequisites, setup and run steps for
  each process, `.env.example`, ports, known limitations.
- `docs/DEMO.md`: scripted 3-5 minute demo, including the MCP assistant moment.
- Secret scan clean; `.env` untracked.
- Pin the Gateway version used (`gg` release) in the README.

## Decision log

Record each Gate 1 outcome and any fallback taken here, with date and reason.
