# CivicSignal Architecture

AI-powered civic issue reporting and resolution platform, built for the Graftcode
"Build Without APIs" hackathon.

Status: **Hours 0-3 implemented.** Gate 0 passed (project-key check waived); Gate 1 spikes 1,
5 and 6 passed (spike 1 with a runtime shim); evidence in `docs/INTEGRATION_PROOF.md`, decisions
in the `docs/IMPLEMENTATION_PLAN.md` decision log. Anything still marked
`[VERIFY]` is a claim we have not yet confirmed against a running Gateway. Do not build on a
`[VERIFY]` item until the matching gate in `docs/IMPLEMENTATION_PLAN.md` has passed.

Source of truth for Graftcode behaviour: https://docs.graftcode.com/ . Never invent SDK
methods, package names or registry URLs. Install commands come from a running Gateway's Vision
page (`/GV`) or its logs.

## 1. Hackathon requirements and how we meet them

| Requirement | How CivicSignal meets it |
|---|---|
| Meaningful frontend-to-backend integration via Graftcode | The resident UI (browser) imports a generated npm Graft and calls `PublicApi` methods (submit, track) on the public Gateway. No REST routes, no hand-written client. |
| Meaningful backend-to-backend integration via Graftcode | The Node API (a Receiver) installs a Graft of the Python AI service and calls it as a typed import. The Next.js server also calls the admin Gateway through a Graft. |
| AI and MCP integration | Python service classifies, scores severity and detects duplicates (LLM with heuristic fallback). A separate MCP Gateway exposes read-only admin tools to an AI assistant, with no MCP server code. |
| Public GitHub repo with README and setup instructions | `README.md` with prerequisites, `.env.example`, and a one-command-per-service run guide. Delivered in the final hour. |
| Working demonstration | `docs/DEMO.md` script with seeded data: report, auto-dedupe, admin triage, status update, AI assistant over MCP. |

## 2. System overview

```
                        UNTRUSTED                                   TRUSTED SERVER ZONE
 ┌───────────────────────────────────┐        ┌────────────────────────────────────────────────────────┐
 │ Browser (Next.js client comps)    │        │                                                        │
 │  resident: submit / track / map   │─Graft A─▶ gg#1 PUBLIC gateway :4001  (PublicApi only)           │
 │  admin UI: login form only        │ ws(s)  │        │                                               │
 └───────────────┬───────────────────┘        │        ▼                                               │
                 │ HTTPS (cookie session)     │   services/api  (Node/TS Receiver, one built module)   │
                 ▼                            │        │   ├─ PublicApi   ← gg#1 (--types PublicApi)  │
 ┌───────────────────────────────────┐        │        │   ├─ AdminApi    ← gg#2 (--types AdminApi)   │
 │ Next.js SERVER (Server Actions /  │─Graft C─▶ gg#2 ADMIN gateway :4002  (needs serviceKey)         │
 │ Route Handlers)                   │ ws     │        │   └─ McpTools    ← gg#3 (--types McpTools)   │
 │  holds SERVICE_KEY, session secret│        │        ├──────────────▶ PostgreSQL (Prisma)          │
 └───────────────────────────────────┘        │        │                                               │
                                              │        └─Graft B─▶ gg#4 AI gateway :4101                │
 Claude Desktop / Cursor ──MCP /mcp──────────────────────────────▶ gg#3 MCP gateway :4003 (local only)  │
                                              │                   services/ai (Python Receiver: CivicAI) │
                                              └────────────────────────────────────────────────────────┘
```

Gateways are plain `gg` processes started with different `--types` / `--methods` / ports over
the same built Node module (gg#1-#3), plus one over the Python module (gg#4). Flags used are all
from the Gateway CLI reference: `--port`, `--httpPort`, `--types`, `--methods`,
`--mcpBaseClass`, `--corsConfig`.

### Graftcode capability map

| Capability | Path | Notes |
|---|---|---|
| Frontend to backend | Browser, Graft A, gg#1 `PublicApi` | Client components only (`"use client"`), call in `useEffect`; needs the documented `next.config` workaround. |
| Backend to backend | Node `services/api`, Graft B, gg#4 `CivicAI` | Node Caller of a Python Receiver; also Next.js server, Graft C, gg#2 `AdminApi`. |
| AI and MCP | gg#3 `/mcp`, AI assistant | Every exposed **static** method is an MCP tool; instance methods are not. |

## 3. Security model and trusted boundary

### 3.1 Why the earlier `adminToken` design was rejected

A token passed as a method parameter from a browser Graft is visible to anyone who opens the
bundle or the WebSocket frames. Browser WebSocket handshakes cannot set custom headers, so there
is no browser-safe secret. Therefore **no privileged call is ever made from browser code**.

### 3.2 Zones

| Zone | Contains | Rule |
|---|---|---|
| Untrusted | Browser, any Caller of the public Gateway | Can only reach `PublicApi`. Treated as hostile input. |
| Trusted server | Next.js server runtime, admin and MCP Gateways, Node API, Python AI, Postgres | Holds all secrets. Admin/MCP/AI/DB ports are never published to the internet. |

### 3.3 Administrative flow

1. Admin opens `/admin/login` and submits a password. A **Server Action** compares it to
   `ADMIN_PASSWORD` server-side (constant-time compare) and sets an `HttpOnly`, `Secure`,
   `SameSite=Strict` cookie holding an HMAC-signed session (`SESSION_SECRET`, Node `crypto`, no
   extra auth library).
2. Every admin page and action runs on the Next.js **server**, verifies the cookie, then calls
   the admin Gateway through Graft C, passing `serviceKey = SERVICE_KEY` as the first argument.
3. `AdminApi` validates `serviceKey` (default deny, constant-time compare) before any business
   effect. It never logs the key and never echoes it in an exception message.
4. The browser receives only rendered output / JSON from the server. `SERVICE_KEY`,
   `ADMIN_PASSWORD` and `SESSION_SECRET` are never prefixed `NEXT_PUBLIC_` and never imported
   into a client component.

Graft headers (`GraftConfig.setHeaders`) are process-wide per the docs, so we use a per-call
parameter, which the docs recommend for multi-user callers.

Gate 1 spike 5 **passed** (Hour 3): the npm Graft is imported and called from the Next.js
server runtime (Server Action and Server Components) with `serverExternalPackages`
(`docs/INTEGRATION_PROOF.md` section 9). The standalone "admin BFF" fallback is not needed. The trusted-boundary rule is
unchanged: the browser never holds the key.

### 3.4 Surface isolation

- `--types` / `--methods` restrict what each Gateway publishes. Each Gateway must pass the
  Hour 0 / Gate 1 test: the public Graft does not export `AdminApi`, and the public
  Gateway's `tools/list` shows no admin tools.
- The public Graft package is the only generated package shipped to browser code.
- Keep Prisma, DB, HTTP and framework types off every public signature.

### 3.5 Network exposure

- Only gg#1's WebSocket port is browser-reachable (behind `wss://` TLS termination for any
  hosted demo). gg#2, gg#3, gg#4 and Postgres are not published. In Docker/hosting that means
  an internal network; locally it means localhost.
- The Gateway CLI documents no bind-address option, so we **do not rely on bind addresses**.
  Isolation comes from network rules, plus the `serviceKey` check on the admin surface.
- Vision (`/GV`, port 81 by default) and `/status` expose method metadata: keep them off the
  public internet in any deployment.

### 3.6 MCP exposure

- MCP runs on its own Gateway (gg#3) over a dedicated `McpTools` class. Only **static** methods
  can become tools, and `--methods` lists exactly the intended ones.
- Tools take **no secrets** as parameters (an LLM would have to be given the secret). The
  `McpTools` process reads its own privileges from server-side env (`DATABASE_URL`).
- Default tool set is **read-only**: `listPriorityQueue`, `getComplaintDetails`,
  `getAnalyticsSummary`, `findSimilarComplaints`. One write tool,
  `updateComplaintStatus`, is gated by env `MCP_ALLOW_WRITES=true` (default `false`) and records
  actor `mcp-assistant` in the status history.
- The Gateway documents no authentication for `/mcp` (a JWT plugin is "optional packaging;
  verify"). Therefore MCP is **local/private-network only in the MVP** and never published.
  If it must be reachable remotely, put an authenticating reverse proxy in front.
- CORS for MCP clients: `--corsConfig` with explicit origins, never `*`,
  `allowCredentials=false`.

### 3.7 Public-surface hardening

- Validate and cap all input (title/description length, lat/lng range, category enum, max image
  bytes). Reject, do not truncate silently.
- Idempotency: `clientRequestId` unique key so a transport retry cannot create duplicates
  (the Gateway has no built-in retry or exactly-once).
- Resident tracking uses an unguessable `trackingCode` (128-bit random, base64url). Public views
  never include reporter name or contact.
- Basic abuse limits: per-day cap on submissions per `clientRequestId` prefix / browser id, plus
  AI-call budget cap. Real rate limiting is out of MVP scope and is documented as a limitation.

### 3.8 Secrets inventory

| Secret | Lives in | Never in |
|---|---|---|
| `GC_PROJECT_KEY` | Gateway process env | CLI args in shared shells, images, git |
| `SERVICE_KEY` | Next.js server env, `AdminApi` process env | Any `NEXT_PUBLIC_*`, client bundle, MCP params |
| `ADMIN_PASSWORD`, `SESSION_SECRET` | Next.js server env | Browser, git |
| `DATABASE_URL` | Node API + MCP process env | Browser, git |
| `ANTHROPIC_API_KEY` (LLM) | Python AI process env | Browser, git, logs |

`.env` and `.env.*` are gitignored; only `.env.example` with placeholders is committed. Run a
secret scan before the first public push. `GG_DEBUG` stays off (it logs invocation bytes).

## 4. Services and contracts

All public signatures follow the documented portable baseline: primitives, strings, plain
models, language arrays. **No** `Date`, `Decimal`, `Map`, `dict`, `tuple`, `List<T>`, generics,
callbacks or streams. Dates are ISO-8601 strings; IDs are strings.

Exact method names and model shapes are drafts until Gate 1 confirms that models and arrays of
models survive Graft generation in both directions. Fallback shape: flat primitive parameters
or a JSON string.

### 4.1 `services/api` (Node/TS, compiled to CommonJS, hosted by `gg`)

`PublicApi` (gg#1)
- `submitComplaint(input)` returns `{ trackingCode, status, category, severity, isDuplicate, message }`
- `trackComplaint(trackingCode)` returns status, category, severity, timeline entries (no PII)
- `listMapPins()` anonymised pins for the map (P1)
- `getPublicStats()` aggregate counts (P1)

`AdminApi` (gg#2, every method takes `serviceKey` first)
- `listQueue(serviceKey, filters)` sorted by `priorityScore`
- `getComplaint(serviceKey, id)`
- `updateStatus(serviceKey, id, newStatus, note, actor)`
- `getAnalytics(serviceKey)` (P1)

`McpTools` (gg#3, static methods only, see 3.6).

### 4.2 `services/ai` (Python Receiver, gg#4)

`CivicAI` static methods, plain-class models only (a public `dict` or `tuple` hint fails
generation with HTTP 422):
- `analyze(text, hintCategory)` returns category, severity 1-5, reason, summary, confidence,
  source (`llm` or `heuristic`)
- `scoreDuplicates(text, lat, lng, category, candidates)` returns best match id and score
- `classifyPhoto(image, mimeType)` (P1) returns category and severity from an image

The LLM call is optional. With no `ANTHROPIC_API_KEY` or on any failure the service falls back
to deterministic keyword/heuristic classification and tags the result `source=heuristic`.

### 4.3 Duplicate detection (no embeddings, no vector DB)

1. Node pre-filters candidates from Postgres: same category family, status
   `OPEN`/`IN_PROGRESS`, bounding box around the new location, created in the last 30 days.
2. Python scores each candidate: `0.5 * geo + 0.35 * text + 0.15 * category`, with geo from
   haversine decay and text from token/char-trigram similarity.
   Hour 3: the resident form has no coordinates yet, so the geo term uses address similarity
   (same Python `similarity`), and text similarity is the token Jaccard of `CivicSpike.similarity`.
3. Score >= 0.75: the new report is stored as its own row with `duplicateOfId = canonical.id`,
   and the canonical `supportCount` increases. The resident still gets their own tracking code.
   Admin queue shows canonical complaints only.

### 4.4 Priority score

`priorityScore = severity * 20 + supportCount * 5 + daysOpen * 2 + categoryWeight`
Deterministic, computed in Node on write and recomputed nightly or on read in the queue query.
Category weights: WATER_LEAK 15, DRAINAGE 12, POTHOLE 10, STREETLIGHT 8, GARBAGE 6.

## 5. Data model (Prisma, PostgreSQL)

`Complaint`: `id` (cuid), `trackingCode` (unique), `clientRequestId` (unique), `title`,
`description`, `category` (enum POTHOLE, GARBAGE, WATER_LEAK, STREETLIGHT, DRAINAGE, OTHER),
`status` (enum OPEN, IN_PROGRESS, RESOLVED, REJECTED), `severity` (1-5), `severityReason`,
`aiSummary`, `aiConfidence`, `aiSource`, `aiCategory` (AI suggestion, never overwrites
`category`), `analysisStatus` (PENDING, COMPLETE, FAILED; added Hour 3), `analyzedAt`, `lat`, `lng`, `address`, `reporterName`,
`reporterContact`, `photoMime`, `photoBytes` (P1, bytea, size-capped), `priorityScore`,
`supportCount` (default 1), `duplicateOfId` (self-reference), `createdAt`, `updatedAt`,
`resolvedAt`.

`StatusEvent`: `id`, `complaintId`, `fromStatus`, `toStatus`, `note`, `actor`, `createdAt`.

Indexes: `(status, priorityScore desc)`, `(category, status)`, `(lat, lng)`, `createdAt`,
`duplicateOfId`.

`StaffMember` (added 2026-12-05): `id`, `name`, `team`, `active`, `createdAt`. A directory of
people who can be assigned work; no login, password or auth.

`Assignment` (added 2026-12-05): `id`, `complaintId`, `staffMemberId`, `assignedBy`, `note`,
`assignedAt`, `unassignedAt` (null while current).

There is no user account table: admin identity is the server-side session, resident identity is
the tracking code.

Prisma is subject to the Gate 1 compatibility test (Gateway runs the module in an embedded
Node 22). Result (Hour 3): Prisma 7 runs inside the Gateway only with a scoped `TextDecoder` shim,
because the embedded runtime has no ICU (decision log); the `pg` fallback was not needed.

## 6. Repository layout

```
civicsignal/
├─ apps/web/                  Next.js + TS + Tailwind + shadcn/ui
├─ services/
│  ├─ api/                    Node/TS Receiver + Prisma (prisma/schema.prisma)
│  └─ ai/                     Python Receiver (civic_ai.py, pyproject.toml)
├─ spikes/hour0/              minimal receivers + caller proving the integration
├─ infra/                     docker-compose.yml (Postgres), cors.config
├─ scripts/                   dev, seed, mcp-probe
├─ docs/                      ARCHITECTURE.md, IMPLEMENTATION_PLAN.md, INTEGRATION_PROOF.md, DEMO.md
├─ CLAUDE.md  README.md  .env.example
```

No shared-types package: the generated Graft is the contract.

## 7. Technology decisions

Kept: Next.js + TypeScript, Tailwind, shadcn/ui, Node.js, Python, PostgreSQL, Prisma
(conditional), Graftcode.
Excluded on purpose: REST/GraphQL layer, auth provider, Redis, queues, vector DB, ORM
alternatives, Kubernetes. Map (P1) uses Leaflet with OpenStreetMap tiles, added only if time
allows.

## 8. Known limitations (state them in the README)

- No built-in invocation auth, retries, timeouts or readiness endpoint in the Gateway.
- No official Gateway Docker image; we build our own or run `gg` directly.
- Without a Project Key the registry identity changes on Gateway restart, and Grafts must be
  reinstalled from the live Vision command.
- MCP endpoint has no documented auth: private network only.
- Support is pair-specific: each Receiver to Caller direction used must be tested.
