# Integration Proof

Record of verified Graftcode integration results for CivicSignal (Gate 0, see
`docs/IMPLEMENTATION_PLAN.md`). Only facts observed in local runs are recorded here. No secrets,
tokens or project keys appear in this file.

## Status

| Step | Status |
|---|---|
| Node Caller → Python Receiver via generated npm Graft | **Passed** |
| Node Receiver → Python, direct load (plain Node 26, not hosted) | **Passed** |
| Node Receiver → Python inside the Gateway-hosted Node runtime (22.18) | **Passed** (string return) |
| Node Gateway (`PublicSpike`) health: `/status`, `/GV` | **Passed** |
| MCP `tools/list` on the public Gateway | **Passed**: only `ping`, `analyze` |
| MCP `tools/call ping` | **Passed** |
| MCP `tools/call analyze` (object return, section 4) | **Failed**: `<unsupported value>` |
| Graft A install and `ping()` | **Passed** |
| Graft A `analyze()` structured object (section 4) | **Failed**: Caller receives an empty `InvocationContext`, not the object |
| `analyze()` JSON string, direct (section 5) | **Passed**: 9/9 assertions |
| MCP `analyze` JSON string, seven typed fields (section 5) | **Passed** |
| Graft A `analyze()` JSON string, `stateless = true` (section 5) | **Failed**: `InvocationContext` handle (cause: `stateless = true`, see section 6) |
| Graft A `analyze()` JSON string, `stateless = false` (section 6) | **Passed**: string, parses to seven typed fields; `analyze("")` also parseable |
| Graft A async methods, TypeScript Receiver (section 6) | **Failed** with `stateless = true`, **passed** with `stateless = false` |
| Graft A plain-object return, sync and async (section 6) | **Failed** in both `stateless` modes: `InvocationContext` handle |
| MCP plain-object return, sync and async (sections 4, 6) | **Failed**: `<unsupported value>` |
| Full chain Caller → Graft A → Node → Graft B → Python (section 6) | **Passed** with Graft A `stateless = false` |
| Public Gateway method filtering (`--types PublicProbe`), Graft A and MCP (section 7) | **Passed**: admin methods absent and rejected server-side |
| Admin Gateway method filtering (`--types AdminProbe`), Graft A and MCP (section 7) | **Passed**: public methods absent and rejected server-side |
| Network-level isolation of the admin Gateway (section 7) | **Not verified**: Gateways listen on all interfaces; no bind option in the CLI |
| Project-key stability across Gateway restart (section 8) | **Inconclusive**: first keyed start rejected the key (`JwtToken decode failed`); **waived** for Gate 0 (decision log 2026-12-05) |
| Gate 1 spike 1: Prisma 7 inside the Gateway (section 9) | **Failed as-is** (`ERR_NO_ICU`); **passed** with the scoped `TextDecoder` shim |
| Gate 1 spike 5: Graft A from the Next.js server runtime (section 9) | **Passed** (Server Action and Server Components, `serverExternalPackages`) |
| Production chain Next.js server → Graft A → `PublicApi` → Prisma + Graft B → Python (section 9) | **Passed** |

Gate 0 is **closed with one waived check** (project-key stability; decision log in
`docs/IMPLEMENTATION_PLAN.md`, 2026-12-05). Sections 1–2 cover the first Node-to-Python test; sections 4–5 cover
the public Node Receiver (`PublicSpike`), MCP and Graft A; section 6 covers the `stateless`
root cause, the TypeScript probe and the object-return re-test; section 7 covers admin
isolation.

---

## 1. Node → Python (Hour 0 spike)

### Environment (observed)

| Item | Value |
|---|---|
| OS | macOS, Apple Silicon |
| Graftcode Gateway | v1.5.2 |
| Python | 3.14.6 |
| Node.js | 26.7.0 |
| npm | 12.2.1 |

### Python Receiver (observed)

- Package: `civic-spike` v1.0.0 (`spikes/hour0/py-receiver/`)
- Exposed methods:
  - `classify(text)`
  - `severity(text)`
  - `similarity(a, b)`
- Gateway port: 4101 (WebSocket at `/ws`)

### Generated Graft (observed)

- Package: `@graft/pypi-civic-spike@1.0.0`
- Exports: `CivicSpike`, `GraftConfig`
- Caller configuration used (set before the first call):

```js
const { CivicSpike, GraftConfig } = require("@graft/pypi-civic-spike");
GraftConfig.host = "ws://localhost:4101/ws";
GraftConfig.stateless = true;
```

### Gateway communication (observed)

- Transport: WebSocket
- Connection type: 2
- No in-memory execution
- No project key was required by the caller

### Test command

Run from `spikes/hour0/node-receiver/` with the Python Gateway running on port 4101:

```bash
node call-ai.cjs
```

### Results (observed)

| Call | Returned value | JS type |
|---|---|---|
| `classify("Large pothole on Main Street causing traffic problems")` | `"POTHOLE"` | string |
| `severity("Large pothole on Main Street causing traffic problems")` | `2` | number |
| `similarity("Large pothole on Main Street", "Road has a large hole")` | `0.1111111111111111` | number |

Process exit code: `0` (the script calls `process.exit(0)` after the calls complete).

### Conclusions drawn from the observations

These are interpretations, not separate measurements:

- A Python `str` return arrives in Node as a JS `string`; `int` and `float` returns arrive as
  JS `number`. Primitive-only signatures work across the Node/Python boundary.
- The npm Graft uses the method names as exposed (`classify`, `severity`, `similarity`), called
  as static methods on `CivicSpike` with `await`.
- Setting `GraftConfig.host` and `GraftConfig.stateless = true` before the first call is
  sufficient for a remote WebSocket call; no key or credential is needed on the caller side for
  an unkeyed local Gateway.
- The successful test terminated the process explicitly with `process.exit(0)`, because the
  WebSocket connection may keep Node alive (consistent with the documented behaviour). We did
  not independently test whether `process.exit(0)` is strictly necessary.

---

## 2. Setup requirements and quirks

### Python 3.14 shared library: `HYPERTUBE_PYTHON_RUNTIME_PATH`

The Gateway hosting the Python Receiver needs the environment variable
`HYPERTUBE_PYTHON_RUNTIME_PATH` set to the Python 3.14 shared library before it starts. The
actual path is machine-specific and is not recorded here.

### npm 12: remote dependency override

The generated Graft carries a remote dependency. npm 12 refuses it by default; the install
succeeded only with the one-off `--allow-remote=all` override on that single install command.

Exact install command that succeeded:

```bash
npm install --allow-remote=all \
  --registry https://grft.dev/f6663e21-488e-4345-a53d-ac0b1e743ac1__free \
  @graft/pypi-civic-spike@1.0.0
```

The registry ID in this URL belongs to the specific Gateway run used for this installation. It
is not a credential, and it may change after restarting an unkeyed Gateway (see Caveats). Take
the current install command from the running Gateway's Vision page (`/GV`) rather than reusing
this one.

---

## 3. Caveats

| Caveat | Kind |
|---|---|
| The Gateway listens on all interfaces, not only on localhost. | Observed |
| macOS firewall "Block all incoming connections" is enabled on the test machine. | Observed (configuration) |
| Whether the Gateway is unreachable from other hosts has **not** been conclusively verified. Do not rely on the firewall setting alone. | Open |
| Without a project key, we observed the Gateway name and the registry ID change between our Gateway runs. This does not mean every restart must change them. | Observed across our Gateway restarts; stability with a key not yet tested |
| npm 12 needs `--allow-remote=all` for the generated remote dependency (see above). | Observed |
| A Graft call retries a failed WebSocket send once (`maxAttempts: 2`). This contradicts the "no built-in retries" assumption in the plan; non-idempotent calls (submit) must tolerate a repeat. | Observed (section 4) |
| `gg` extracts ~190 MB of binaries into `.graftcode/` in the **current working directory**. Start Gateways from outside the repo, or ignore `.graftcode/`. | Observed |
| Returning a plain object from a Node Receiver method (sync or async) does not reach the Caller by value: `<unsupported value>` over MCP, an `InvocationContext` handle over Graft A in both `stateless` modes. | Observed (sections 4, 6) |
| With Graft A `GraftConfig.stateless = true`, an `async` Receiver method reaches the Caller as an `InvocationContext`, not its value. With `stateless = false` it returns its value. MCP completes async methods either way. | Observed (sections 5, 6); Gateway v1.5.2 |
| A rejected type over MCP returns an error that lists the Gateway's allowed types (`Allowed types: PublicProbe, RequestContext`). Class names on a Gateway are therefore discoverable by any MCP client. | Observed (section 7) |
| Every filtered Gateway also allows a Gateway-provided type `RequestContext` that is not part of our module. What it exposes was not examined. | Observed (section 7); impact open |

---

## 4. Public Node Receiver (`PublicSpike`), MCP and Graft A

Date: 2026-12-05. Same machine and versions as section 1. Gateway v1.5.2.

### Receiver

- Module: `spikes/hour0/node-receiver/index.js` (CommonJS, `package.json` name `receiver`
  v1.0.0). Exports only `{ PublicSpike }`.
- `PublicSpike.ping()` returns a string. `PublicSpike.analyze(text)` is `async`, validates
  `text` (string, non-blank, at most 2000 characters), calls `CivicSpike.classify` and
  `CivicSpike.severity` concurrently, calls `CivicSpike.similarity` against three hardcoded
  spike-only sample reports, and returns a plain object
  `{ success, category, severity, summary, priority, duplicateScore, error }`.
  `priority` uses ARCHITECTURE.md 4.4 with `supportCount = 1`, `daysOpen = 0`, `OTHER` weight 0.
- Graft B is configured at module load (`GraftConfig.host` from `AI_GATEWAY_WS`, default
  `ws://localhost:4101/ws`; `stateless = true`).

### Gateway command (observed working)

Run from a working directory outside the repo (see the `.graftcode/` caveat):

```bash
gg --runtime nodejs \
  --modules <repo>/spikes/hour0/node-receiver/index.js \
  --types PublicSpike --port 4001 --httpPort 4011
```

- The hosted runtime is the Gateway's embedded **Node.js 22.18**
  (`libHypertubeNodejs2218RuntimeNative`), not the system Node.
- `require("@graft/pypi-civic-spike")` resolves to the package's CommonJS build (`index.cjs`)
  through its `exports` map. Requiring the package directory by absolute path bypasses `exports`
  and loads the ESM build, which fails to load in the Gateway with `ERR_REQUIRE_ASYNC_MODULE`.

### Direct test (plain Node, not hosted): passed

`node test-receiver.cjs` in `spikes/hour0/node-receiver/`, exit code 0:

| Call | Result |
|---|---|
| `ping()` | `"civicsignal-node-receiver:ok"` |
| `analyze("Large pothole on Main Street causing traffic problems")` | `success:true, category:"POTHOLE", severity:2, priority:55, duplicateScore:0.4166666666666667` |
| `analyze("Deep pothole near school")` | `success:true, category:"POTHOLE", severity:4, priority:95, duplicateScore:0.18181818181818182` |
| `analyze("")`, `analyze("   ")` | `success:false, error:"text must not be empty"` |
| `analyze(42)` | `success:false, error:"text must be a string"` |
| `analyze("x".repeat(2001))` | `success:false, error:"text must be at most 2000 characters"` |
| `analyze("pothole")` with `AI_GATEWAY_WS` pointing at a closed port | `success:false, error:"AI service unavailable"` |

In the failure case the SDK logged `WebSocket send failed, retrying ... "attempt":1,"maxAttempts":2`
before giving up.

### MCP (`spikes/hour0/mcp-probe.mjs` against `http://localhost:4001/mcp`)

| Request | Result |
|---|---|
| `tools/list` | `ping` (no params), `analyze` (`text` typed `["string","integer","number"]`) |
| `tools/call ping` | `structuredContent.value = "civicsignal-node-receiver:ok"` |
| `tools/call analyze` (valid, blank, numeric, over-long input) | `content[0].text = "<unsupported value>"`, no `structuredContent` |
| `tools/call whoami` (not exposed) | JSON-RPC error `-32602 Invalid fully qualified member name` |

A throwaway diagnostic module (scratch directory, port 4005, since removed) narrowed this down
over MCP: an `async` method returning a string works; a sync plain object, an async plain
object and a class instance all return `<unsupported value>`; an async method that calls
Python through Graft B and returns a JSON string works (`{"category":"POTHOLE","severity":4}`).
So async methods and the hosted Node → Python hop work; object return values do not.

Plain JavaScript gives the generator no type information: `text` is inferred as
string-or-number, and the return type is unknown.

### Graft A (real npm Caller)

Installed in a temporary directory outside the repo, using the command printed by the running
Gateway, plus the one-off npm 12 flag:

```bash
npm install --allow-remote=all \
  --registry https://grft.dev/e648f42b-5ad0-45e5-a60a-32f0816a6c77__free \
  @graft/npm-receiver_0ld0hv@1.0.0
```

The registry ID belongs to that Gateway run. Across two unkeyed runs the registry ID and
Gateway name changed (`cac8111b...` to `e648f42b...`), while the package name
`@graft/npm-receiver_0ld0hv` stayed the same.

- Exports: `PublicSpike`, `GraftConfig`. Generated types: `ping(): Promise<string>`,
  `analyze(text: unknown): Promise<unknown>`.
- Caller configuration: `GraftConfig.host = "ws://localhost:4001/ws"`, `GraftConfig.stateless = true`.

| Call | Result |
|---|---|
| `ping()` | `typeof string`, `"civicsignal-node-receiver:ok"` |
| `analyze("Large pothole on Main Street causing traffic problems")` | no exception; `typeof object`, prototype `InvocationContext`, no own keys, all seven fields `undefined`, `JSON.stringify` gives `{}` |
| `analyze("")` | same as above: `InvocationContext`, all fields `undefined` |

Exit code 0. The Gateway log showed no errors or warnings for these calls.

The returned `InvocationContext` exposes remote-reference operations (`getInstanceField`,
`invokeInstanceMethod`, `getValue`, `execute`, ...). Interpretation: invocation succeeds and
the Receiver runs, but a JS object return is passed back as a reference to the
Receiver-side object rather than serialized by value. With `stateless = true` that reference
is not a usable result. These SDK methods are not part of the documented Graft API and were
not called.

### Conclusion

Object returns from a plain-JavaScript Node Receiver are not received by value over either
MCP or Graft A in this setup. Strings and numbers are. This is Gate 1 spike 2; the decision is
pending and is recorded in the `IMPLEMENTATION_PLAN.md` decision log once made.

> Correction added after section 5: the Graft A result above is confounded. `analyze()` was
> both `async` and object-returning, and section 5 shows every `async` method fails over Graft A
> regardless of return type. A **sync** object return over Graft A has not been tested. The MCP
> object failure stands (a sync object also failed over MCP).

---

## 5. `analyze()` returns a JSON string

Date: 2026-12-05. Decision: `IMPLEMENTATION_PLAN.md` decision log. `analyze()` builds the same
seven-field object as before and returns `JSON.stringify(result)` on every branch (success,
empty, whitespace-only, non-string, over 2000 characters, AI service failure). Logic, validation,
Python calls, priority formula and spike samples are unchanged. `ping()` is unchanged.

### Direct test: passed

`node test-receiver.cjs` in `spikes/hour0/node-receiver/`, exit code 0, `All 9 passed`. Every
`analyze()` result is asserted to be a string, parsed, and checked for exactly the seven fields
with types `success` boolean, `category` string, `severity` number, `summary` string,
`priority` number, `duplicateScore` number, `error` string.

| Call | Parsed result |
|---|---|
| `analyze("Large pothole on Main Street causing traffic problems")` | `success:true, category:"POTHOLE", severity:2, priority:55, duplicateScore:0.4166666666666667, error:""` |
| `analyze("Deep pothole near school")` | `success:true, severity:4, priority:95` |
| `analyze("")`, `analyze("   ")` | failure shape, `error:"text must not be empty"` |
| `analyze(42)` | failure shape, `error:"text must be a string"` |
| `analyze("x".repeat(2001))` | failure shape, `error:"text must be at most 2000 characters"` |
| `analyze("x".repeat(2000))` | accepted (`success:true`, category `OTHER`) |
| AI Gateway unreachable (child process, `AI_GATEWAY_WS` at a closed port) | failure shape, `error:"AI service unavailable"` |

Negative control: with `index.js` stubbed to return a plain object, the test fails with
`analyze() must return a string, got object` (exit code 1).

### MCP: passed

Gateway restarted (same command, started outside the repo). `node mcp-probe.mjs
http://localhost:4001/mcp`, exit code 0:

| Check | Result |
|---|---|
| `tools/list` | only `analyze`, `ping` |
| `ping` | `structuredContent.value = "civicsignal-node-receiver:ok"` |
| `analyze` (valid) | JSON string; seven fields with the expected types; `POTHOLE`, severity 2, priority 55 |
| `analyze("")` | JSON string; failure shape, `error:"text must not be empty"` |
| Malformed JSON (parser self-test) | rejected: `analyze returned malformed JSON` |

### Graft A: failed for `analyze()`

Reused the scratchpad install of `@graft/npm-receiver_0ld0hv@1.0.0` (no reinstall: the Caller
connects through `GraftConfig.host`; the module signature did not change). The restarted
Gateway printed yet another registry ID (`83ad4b7f...`) for the same package name.

| Call | Result |
|---|---|
| `ping()` | `string`, `"civicsignal-node-receiver:ok"` (passed) |
| `analyze("Large pothole on Main Street causing traffic problems")` | `object`, `InvocationContext`, not a string (failed) |
| `analyze("")` | `object`, `InvocationContext`, not a string (failed) |

Exit code 1. No errors or warnings in the Gateway log.

### Diagnosis: `async` Receiver methods

> **Superseded by section 6.** Every Graft A test in this section used
> `GraftConfig.stateless = true`. Section 6 shows async methods return their values with
> `stateless = false`, so the conclusion below ("an `async` Node Receiver method is not completed
> into its value") holds only for `stateless = true`. Kept as the original record.

The generated wrappers differ only in typing: `ping()` is generated with `@returns
{Promise<string>}` and `.execute()`, `analyze()` with `@returns {Promise<unknown>}` and
`.executeAsync()`. Both then call `getValue()` on the result.

A scratch module with the same names (`PublicSpike`, package `receiver`) but with sync and
async swapped was hosted on port 4001 and called with the same Graft A:

| Receiver method | Graft A receives |
|---|---|
| `static async ping()` returning a string | `InvocationContext` |
| `static analyze(text)` (sync) returning a JSON string | the string `{"sync":true,"text":"x"}` |

So over Graft A, an `async` Node Receiver method is not completed into its value, whatever it
returns. MCP does complete it (section 4: async string over MCP works).

This contradicts the docs (https://docs.graftcode.com/core-concepts/invocation-lifecycle):
"Native async (`Task`, `Promise`, `async def`, …) is **completed on the Receiver** before the
result is serialized." The documented Caller pattern is a plain `await` on the generated call,
which is what the test does. No Node-specific flag or `GraftConfig` key for this is documented.

`analyze()` cannot simply be made sync: the Python Graft's calls go over WebSocket and return
thenables, so the Receiver must await them.

### Outstanding (as of section 5; resolved items marked)

- Graft A `analyze()`: open (async completion). **Resolved in section 6** (`stateless = false`).
- Sync object return over Graft A: untested. **Tested in section 6**: fails.
- Admin isolation and project-key stability: not yet run.

---

## 6. Root cause: Graft A `stateless` mode; TypeScript probe; object re-test

Date: 2026-12-05. Gateway v1.5.2 (latest GitHub release at the time, published 2026-11-30),
embedded Node.js 22.18. All probe modules, Callers and Gateway working directories were in a
scratch directory outside the repo. `PublicSpike` (JSON-string version from section 5) was not
modified.

### 6.1 TypeScript probe Receiver (observed)

Scratch module `ts-probe` (TypeScript 7.0.2, `module: commonjs`, `target: ES2022`, `strict`),
class `TypeScriptProbe` with `ping(): string`, `async asyncPing(): Promise<string>`,
`syncAnalyze(text: string): string`, `async analyze(text: string): Promise<string>`. The compiled
JavaScript keeps native `async` methods that return Promises.

Hosting findings:

| Layout / export form | Gateway result |
|---|---|
| Compiled to `dist/`, `package.json` only in the package root | Warning `Dependency tree resolution failed ... package.json not found in .../dist`; `tools/list` empty |
| `dist/package.json` added; tsc default output (`exports.TypeScriptProbe = TypeScriptProbe`), `--types TypeScriptProbe` | No warning; `tools/list` empty |
| Same, `--types ts-probe.TypeScriptProbe` | Gateway fails: "Your service has not exposed any types. Check if filters matches class namespaces and names." |
| Same, no `--types` | `tools/list` empty |
| Source uses `export = { TypeScriptProbe }` (emits `module.exports = { TypeScriptProbe }`), `--types TypeScriptProbe` | All four methods exposed |

Generated Graft A (`@graft/npm-ts-probe_fydq50@1.0.0`) declarations: all four methods
`Promise<string>`; parameters `unknown`. Async methods use `.executeAsync()`, sync methods
`.execute()`. For comparison, the plain-JS `PublicSpike.analyze` was generated as
`Promise<unknown>`.

### 6.2 `stateless` comparison through a real Graft A Caller (observed)

Callers awaited the generated calls (documented pattern); no undocumented SDK methods were used.

| Receiver / method | `stateless = true` | `stateless = false` |
|---|---|---|
| `TypeScriptProbe.ping()` (sync) | string `"typescript-sync-ok"` | same |
| `TypeScriptProbe.asyncPing()` | `InvocationContext` | string `"typescript-async-ok"` |
| `TypeScriptProbe.syncAnalyze("sync text")` | string, parses to `{success:true, summary:"sync text"}` | same |
| `TypeScriptProbe.analyze("async text")` | `InvocationContext` | string, parses to `{success:true, summary:"async text"}` |
| `PublicSpike.ping()` (plain JS, sync) | string | string |
| `PublicSpike.analyze("Large pothole on Main Street causing traffic problems")` | `InvocationContext` | string; parsed fields `success` boolean, `category` string, `severity` number, `summary` string, `priority` number, `duplicateScore` number, `error` string; `POTHOLE`, severity 2, priority 55 |
| `PublicSpike.analyze("")` | `InvocationContext` | string; failure shape, `error:"text must not be empty"` |

Exit codes: 1 for every `stateless = true` run, 0 for every `stateless = false` run above. MCP
returned all `TypeScriptProbe` methods correctly (async included). The `PublicSpike` row with
`stateless = false` is the full chain Caller → Graft A → Node Receiver → Graft B → Python.

### 6.3 Plain-object re-test (observed)

Scratch module `object-probe`, class `ObjectProbe` (plain JS), returning the same seven-field
shape as `analyze()`: `syncString()`, `async asyncString()`, `syncObject()`,
`async asyncObject()`. Graft A `@graft/npm-object-probe_sk5qsw@1.0.0`, installed with the
command printed by that Gateway run. Generated types: strings `Promise<string>`, objects
`Promise<unknown>`.

| Method | Graft A `stateless = false` | Graft A `stateless = true` | MCP |
|---|---|---|---|
| `syncString()` | string `"sync-string-ok"` | string | string |
| `asyncString()` | string `"async-string-ok"` | `InvocationContext` | string |
| `syncObject()` | `InvocationContext` | `InvocationContext` | `<unsupported value>` |
| `asyncObject()` | `InvocationContext` | `InvocationContext` | `<unsupported value>` |

Exit code 1 for both Caller runs (object methods failed).

### 6.4 Documentation claims (quoted, not tested further)

- `stateless` is "`false` by default"
  (https://docs.graftcode.com/reference/configuration-keys-and-precedence).
- `stateless = true`: "Generated/runtime hint for independently routable operations";
  `stateless = false`: "Allows stateful remote object semantics"
  (https://docs.graftcode.com/how-to-guides/stateless-vs-stateful-graft-calls).
- Stateful risks are documented for **instance** objects: they "require connection/session
  affinity and can be lost on Gateway restart or scale-in"
  (https://docs.graftcode.com/how-to-guides/configure-graft-invocation).
- "Native async (`Task`, `Promise`, `async def`, …) is **completed on the Receiver** before the
  result is serialized" (https://docs.graftcode.com/core-concepts/invocation-lifecycle). No
  documentation says this depends on `stateless`.
- Node.js note: "In stateless mode, `await` the top-level generated call rather than each
  returned accessor" (https://docs.graftcode.com/reference/known-limitations).
- The v1.5.0–v1.5.2 release notes contain no entries about async or Promise returns, and no
  matching issues were found in the Gateway GitHub repo.

### 6.5 Interpretation

- The section 5 failure is explained by the Graft A Caller's `stateless = true`, not by plain
  JavaScript method metadata. TypeScript changes the generated types but not this behaviour.
- `stateless = true` breaking async results is not documented. It appears to be a Gateway/SDK
  behaviour or bug in v1.5.2.
- Plain-object returns from a Node Receiver are not usable in either mode in this setup, so the
  JSON-string contract stays.
- Our public API is static methods only (no remote instances), so the documented stateful
  instance risks do not apply directly.

### 6.6 Untested assumptions

- `stateless = false` behaviour under concurrent Callers, Gateway restart or reconnect.
- `stateless = false` in a browser bundle or the Next.js server runtime (Gate 1 spikes 4, 5).
- Object returns from a TypeScript Receiver with a declared result class.
- Other Gateway versions.

### Remaining Gate 0 checks (as of section 6)

- Admin isolation: `--types` hides an admin class from the public Graft and `/mcp` (no admin
  class exists yet). **Tested in section 7.**
- Project-key stability across a Gateway restart (needs the human-created project key).

---

## 7. Admin isolation with `--types`

Date: 2026-12-05. Gateway v1.5.2, embedded Node.js 22.18. A temporary diagnostic Receiver, its
Gateways' working directories and both Callers were in a scratch directory outside the repo; all
were removed afterwards. No CivicSignal file or Gateway was used.

### Diagnostic Receiver

Plain-JS CommonJS module `isolation-probe` exporting `{ PublicProbe, AdminProbe }`, harmless
hardcoded data only (no DB, credentials, network or user data):

- `PublicProbe.ping()` returns `"public-probe-ok"`; `PublicProbe.reportStatus()` returns
  `"public-status-ok"`.
- `AdminProbe.adminPing()` returns `"admin-probe-ok"`; `AdminProbe.listAdminRecords()` returns a
  JSON string of three fake records; `AdminProbe.updateAdminRecord(id, status)` returns a JSON
  string echoing its arguments.

### Gateway commands (each started from its own scratch working directory)

```bash
gg --runtime nodejs --modules <scratch>/receiver/index.js --types PublicProbe --port 4201 --httpPort 4211
gg --runtime nodejs --modules <scratch>/receiver/index.js --types AdminProbe  --port 4202 --httpPort 4212
```

No project key, `GG_DEBUG` unset. Each Gateway printed its own registry ID and package name:
public `@graft/npm-isolation-probe_62e8ab@1.0.0`, admin `@graft/npm-isolation-probe_wmsm56@1.0.0`.
Both installed with the printed command plus the one-off `--allow-remote=all`, into separate
Caller directories.

### Gateway health and published type information (observed)

| Check | Public (4201) | Admin (4202) |
|---|---|---|
| `/status` | 200 `OK` | 200 `OK` |
| `/GV` | 200 | 200 |
| Generated Graft exports | `GraftConfig`, `PublicProbe` | `GraftConfig`, `AdminProbe` |
| Generated methods | `ping(): Promise<string>`, `reportStatus(): Promise<string>` | `adminPing()`, `listAdminRecords()`, `updateAdminRecord(id: unknown, status: unknown)`, all `Promise<string>` |
| Files in the package mentioning the other class or its methods | none | none |
| MCP `tools/list` | `["ping","reportStatus"]` | `["adminPing","listAdminRecords","updateAdminRecord"]` |

Vision renders client-side and loads its type list after a session-token request; neither the
served HTML nor a headless-browser render contained type names, so the Vision type list was
**not machine-verified**. The generated packages and `tools/list` are the verified published
type information.

### Graft A (observed; documented API only, `GraftConfig.stateless = false`)

The server-side check uses the **admin** Graft with `GraftConfig.host` pointed at the **public**
Gateway, which is what a Caller holding the admin package would do. A missing client-side
declaration alone is not treated as evidence.

| Caller package → Gateway | Call | Result |
|---|---|---|
| public → public | `ping()` | `"public-probe-ok"` |
| public → public | `reportStatus()` | `"public-status-ok"` |
| public → public | `AdminProbe` | not exported by the public package |
| **admin → public** | `adminPing()`, `listAdminRecords()`, `updateAdminRecord("fake-001","RESOLVED")` | each rejected: `Error: Type AdminProbe not allowed.` |
| admin → admin | `adminPing()` | `"admin-probe-ok"` |
| admin → admin | `listAdminRecords()` | `[{"id":"fake-001","status":"OPEN"},{"id":"fake-002","status":"IN_PROGRESS"},{"id":"fake-003","status":"RESOLVED"}]` |
| admin → admin | `updateAdminRecord("fake-001","RESOLVED")` | `{"updated":true,"id":"fake-001","status":"RESOLVED"}` |
| **public → admin** | `ping()`, `reportStatus()` | each rejected: `Error: Type PublicProbe not allowed.` |

### MCP (observed)

Public Gateway `http://localhost:4201/mcp`:

| `tools/call` params | Result |
|---|---|
| `ping`, `reportStatus` | `"public-probe-ok"`, `"public-status-ok"` |
| `adminPing`, `listAdminRecords`, `updateAdminRecord` (bare names) | JSON-RPC error `-32602 Invalid fully qualified member name` |
| `AdminProbe.adminPing` (dotted) | `isError: true`, text `Error: Type AdminProbe not allowed. Allowed namespaces: Allowed types: PublicProbe, RequestContext` |
| `adminPing` with `class: "AdminProbe"` | same `Type AdminProbe not allowed` error |

Admin Gateway `http://localhost:4202/mcp`: the three admin methods return the same values as
over Graft A; `ping` and `reportStatus` give `-32602 Invalid fully qualified member name`;
`PublicProbe.ping` gives `Type PublicProbe not allowed. ... Allowed types: AdminProbe,
RequestContext`.

### Network exposure (observed)

| Item | Observation |
|---|---|
| Listeners, public Gateway | `*:4201`, `*:4211` (all interfaces) |
| Listeners, admin Gateway | `*:4202`, `*:4212` (all interfaces) |
| Bind / listen-address option | None in `gg --help` (v1.5.2). `--config PATH` exists; no documented bind key was found or tried. |
| macOS firewall (read with `socketfilterfw`, not changed) | Global state 2, "blocking all non-essential incoming connections"; stealth mode on |
| Same-host request to the machine's LAN address, ports 4201 and 4202 | Empty reply (curl exit 52). Not a test from another host; inconclusive. |

### Interpretation

1. **Method-level exposure isolation (`--types`): verified.** Each Gateway publishes, lists and
   executes only its selected type. Calls to the other type are rejected by the Gateway itself,
   over both Graft A and MCP, including when the Caller holds the other Graft package.
2. **Gateway endpoint separation: verified.** Public and admin surfaces are separate processes,
   ports, registry identities and generated packages.
3. **Network-level isolation: not verified.** Both Gateways listen on all interfaces, the CLI has
   no bind option, and no test from another host was run. The admin Gateway must be kept off
   public networks by network controls (host firewall, container network, no published port);
   its port not being advertised is not isolation. `--types` is not a network control, and the
   admin surface still needs its `serviceKey` check (ARCHITECTURE.md 3.3).

Also observed: rejection errors over MCP disclose the Gateway's allowed type names, and every
Gateway allows a Gateway-provided `RequestContext` type. What `RequestContext` exposes was not
examined.

### Remaining Gate 0 checks

- Project-key stability across a Gateway restart (needs the human-created project key).
- Network-level isolation of the admin Gateway is unverified (a deployment concern; see above).

Gate 0 remains **incomplete**.

---

## 8. Project-key stability (attempt 1: inconclusive)

Date: 2026-12-05. Gateway v1.5.2. Temporary Receiver `project-key-probe` (class
`ProjectKeyProbe`, `ping()` and `identity()`, no secrets or data) in a scratch directory outside
the repo.

### Key handling (documented mechanism)

- The Gateway reads the portal project key from the environment variable `GC_PROJECT_KEY`,
  which overrides `--projectKey` (https://docs.graftcode.com/reference/environment-variable-reference,
  https://docs.graftcode.com/reference/gateway-cli-reference). `--projectKey` was not used, so
  the key never appeared in process arguments (checked: 0 occurrences of `--projectKey`).
- The key was inherited by the `gg` process only; it was unset for every other command. Its
  value was never printed. Logs were checked for key-shaped strings by pattern only (`dev:`,
  `eyJ`): 0 occurrences.

### Observed

```bash
gg --runtime nodejs --modules <scratch>/receiver/index.js --types ProjectKeyProbe --port 4301 --httpPort 4311
```

The Gateway exited during startup:

```
Gateway 1.5.2  /  Your code. Every language.
[Error] Error decoding projectKey: JwtToken decode failed: Invalid input: too much fill
```

No server started (`/status` and `/GV` unreachable), so no Gateway name, registry ID or package
was produced and nothing could be compared.

### Interpretation

The value supplied in `GC_PROJECT_KEY` could not be decoded as the expected JWT. "Too much fill"
indicates base64 padding the decoder did not accept, which is consistent with extra characters
(quotes, whitespace, a line break) or an incomplete copy. The key's content was not inspected.
The docs' example format is `dev:<jwt-copied-from-portal>`
(https://docs.graftcode.com/how-to-guides/use-a-portal-project-key).

### Status

Project-key stability is **not tested**. Gate 0 remains **incomplete**.

---

## 9. Hour 3: production `PublicApi` Receiver (Gate 1 spikes 1 and 5)

Date: 2026-12-05. Gateway v1.5.2, embedded Node.js 22.18. Python Gateway from section 1 (port
4101) kept running and unchanged; `civic_spike.py` and `call-ai.cjs` unchanged. `node call-ai.cjs`
re-run before the work: `POTHOLE`, `2`, `0.1111111111111111`, exit 0.

### Receiver build and hosting

- Source `services/api/src/receiver.ts` (`class PublicApi`, `export = { PublicApi }`), built by
  `npm run build:receiver` (`tsconfig.receiver.json`: `module commonjs`, `moduleResolution node10`,
  `rewriteRelativeImportExtensions`) to `services/api/dist/src/receiver.js`, plus a generated
  `dist/src/package.json` (name `civicsignal-public-api`). `module node16` was rejected: TypeScript
  treats the ESM-typed Graft package as ESM (`TS1479`), although `require` loads its `index.cjs`.
- Prisma generator option `moduleFormat = "cjs"`: the default output uses `import.meta.url`, which
  cannot compile to CommonJS. The CJS output works for the ESM scripts too (smoke tests pass).
- Gateway command (from a working directory outside the repo, `DATABASE_URL` in the environment):

```bash
gg --runtime nodejs --modules <repo>/services/api/dist/src/receiver.js --types PublicApi --port 4001 --httpPort 4011
```

- `GC_PROJECT_KEY` was present in the shell environment; the Gateway exited with
  `JwtToken decode failed` (as in section 8). Started with `env -u GC_PROJECT_KEY` (unkeyed, per the
  Gate 0 waiver). The key's value was not read or printed.
- MCP `tools/list` on 4001: `ping()`, `submitReport(residentId, category, title, description,
  address, requestId)`, `listResidentReports(residentId, filter)`.

### Embedded runtime has no ICU (observed)

| Symptom | Cause | Resolution |
|---|---|---|
| Module load failed: `SyntaxError: Invalid regular expression: /[^\p{L}\p{N}]+/gu: Invalid property name in character class` | Unicode property escapes need ICU | ASCII class `/[^a-z0-9]+/g` |
| Every Prisma query failed: `PrismaClientKnownRequestError ERR_NO_ICU` | Prisma 7 query-compiler WASM glue: `new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0})`; `fatal` needs ICU | `src/gateway-runtime.ts`, first import of the Receiver: only if that construction throws `ERR_NO_ICU`, subclass `TextDecoder` to drop `fatal`. Inactive in plain Node (checked). |

With the shim (first in a scratch probe on port 4005, then in the Receiver) Prisma reads and
writes work inside the Gateway.

### Graft A install (observed)

Command printed by the Gateway:
`npm install --registry https://grft.dev/<registry-id>__free @graft/npm-civicsignal-public-api_rh4k6r@0.1.0`.
In `apps/web` this failed (404 for `eslint`): `--registry` applies to every package, and npm
re-resolved the app's existing dependencies against grft.dev. Installed with a scoped registry
instead (standard npm config; the dependency `hypertube-nodejs-sdk@3.2.1` is on the public npm
registry):

```bash
npm install --allow-remote=all --@graft:registry=https://grft.dev/<registry-id>__free @graft/npm-civicsignal-public-api_rh4k6r@0.1.0
```

Graft B was installed into `services/api` with the Python Gateway's printed command plus
`--allow-remote=all` (`@graft/pypi-civic-spike@1.0.0`). Generated Graft A types: all three methods
`Promise<string>`. The package name stayed the same across the Receiver rebuild and Gateway restart; the
registry ID changed. Requiring the package by absolute path loads its ESM build
(`ERR_REQUIRE_ASYNC_MODULE`); resolve it by package name.

### Graft A (plain Node Caller, `stateless = false`): passed

| Check | Result |
|---|---|
| `ping()` | `"civicsignal-public-api:ok"` |
| `submitReport` (deep pothole) | string; parsed `ok:true`, `analysisStatus COMPLETE`, severity 4, `aiCategory POTHOLE` |
| Same `requestId` again | `replayed:true`, same tracking code |
| 3 concurrent submits, different requests | all `COMPLETE`, 3 distinct tracking codes |
| 2 concurrent submits, same `requestId` | one `replayed:false`, one `replayed:true`, same tracking code |
| `listResidentReports` | `ok:true`; no `reporter*` fields in the JSON |

### Next.js server (spike 5): passed

`apps/web/src/lib/server/public-api.ts` (`server-only`) calls Graft A; `next.config.ts`
`serverExternalPackages: ["@graft/npm-civicsignal-public-api_rh4k6r", "hypertube-nodejs-sdk"]`.
`npm run build` succeeds **without** `DATABASE_URL`. Build output: no Prisma code in `.next/server`;
no Graft, SDK or Gateway URL in `.next/static` (browser). The production server (`next start`, no
`DATABASE_URL`) was driven over HTTP by calling the real Server Action:

| Check | Result |
|---|---|
| Submit | `COMPLETE`, severity 4, `aiCategory POTHOLE`, summary `POTHOLE (severity 4/5): ...` |
| Resend (same `requestId`) | `replayed:true`, same tracking code |
| Similar report, same address | `linkedToExisting:true`, own tracking code; canonical `supportCount` 2, `priorityScore` 100 (= 4·20 + 2·5 + 0 + 10); duplicate row 95 |
| Blank title | `reason: validation`, `title: "Add a short title."` |
| `/my-reports` | renders both reports with the assessment line |

### Failure modes (throwaway Gateways 4006/4007 and Next.js servers 3001-3003, since stopped)

| Scenario | Resident result | Time |
|---|---|---|
| AI Gateway unreachable (Receiver `AI_GATEWAY_WS` → closed port) | `ok:true`, tracking code, `analysisStatus FAILED`, `aiCategory`/`aiSummary` null, not assessed | ~1 s |
| AI Gateway silent (accepts, never answers; `AI_TIMEOUT_MS=2000`, smoke test) | stored as `FAILED` after the timeout | ~2.4 s |
| Public Gateway unreachable (Next.js `PUBLIC_API_WS` → closed port) | `reason: unavailable`, "The reports service is not reachable right now."; `/my-reports` shows its unavailable notice | < 1 s |
| Database unreachable (Receiver `DATABASE_URL` → closed port) | `reason: unavailable`, "The reports database is not reachable right now." | < 1 s |

Log scan of every Gateway, Next.js and smoke log from these runs: 0 occurrences of the real
`DATABASE_URL` or its password, any `postgres://` URL, secret names or JWT prefixes, or stack
traces. Logged errors are class names and Prisma codes only (`P1001`).

### Public Gateway restart under a running Next.js server: recovers

Submit `COMPLETE`; Gateway stopped: next submit `unavailable` (clean message); Gateway restarted
(new registry ID, same package): the next two submits `COMPLETE` with no Graft reinstall and no
Next.js restart.

### Not tested

- Load beyond 3 concurrent submissions.
- Browser (client component) use of Graft A (spike 4); the resident UI uses the server path.
