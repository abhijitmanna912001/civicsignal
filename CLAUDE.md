# CLAUDE.md

Guidance for Claude Code in this repository. Product: **CivicSignal**, an AI-powered civic
issue reporting platform for the Graftcode "Build Without APIs" hackathon. Plans live in
`docs/ARCHITECTURE.md` and `docs/IMPLEMENTATION_PLAN.md`. Read both before changing anything.

## Working rules

1. **Gates first.** No application code until Gate 0 (integration proof) in
   `docs/IMPLEMENTATION_PLAN.md` has passed. Gate 1 spikes decide Prisma vs `pg`, model shapes,
   and the Next.js server/client Graft approach.
2. **Never invent Graftcode APIs, package names, registry URLs or CLI flags.** Source of truth:
   https://docs.graftcode.com/ . Install commands and import names come from a running Gateway's
   Vision page (`/GV`) or its logs. If unsure, check the docs or test, then record the result in
   `docs/INTEGRATION_PROOF.md`.
3. **Keep it simple.** One developer, one day. No REST/GraphQL layer, auth provider, Redis,
   queues or vector DB. Ask before adding any technology not in the architecture.
4. **Security.** No privileged call from browser code. `SERVICE_KEY`, `ADMIN_PASSWORD`,
   `SESSION_SECRET`, `GC_PROJECT_KEY`, `DATABASE_URL`, `ANTHROPIC_API_KEY` are server-side env
   only: never `NEXT_PUBLIC_*`, never in client components, logs, exception messages, commits or
   chat. Only `.env.example` with placeholders is committed. Keep `GG_DEBUG` off.
5. **Git.** Develop on branch `claude/laughing-allen-aor7zr`. Do not commit, push or open a PR
   unless the user asks. Do not put model identifiers in commits or artifacts.
6. Ask for approval before running the Hour 0 commands or any command that downloads and runs
   installers, changes network allowlists or touches credentials.

## Verified Graftcode facts (from the official docs)

- Receiver: plain module with public methods, hosted with `gg <built-module>`. Node Receivers
  are CommonJS JavaScript (compile TS first); Python Receivers host a directory with
  `pyproject.toml`.
- Caller: installs a generated **Graft** with the package manager (npm for Node/Next.js), then
  sets `GraftConfig.host = "ws://host:port/ws"` and `GraftConfig.stateless` **before** the first
  call (the SDK caches config; no reset). Docs default for `stateless` is `false`. Which value
  to use: see "Experimentally verified" below. npm Grafts use camelCase method names. Calls are
  async (`await`).
- Registry URL (install) is not the runtime host (`GraftConfig.host`) and is not a credential.
  Without a project key the registry identity changes on Gateway restart.
- Gateway flags we use: `--port`, `--httpPort`, `--types`, `--methods`, `--mcpBaseClass`,
  `--corsConfig`. Default port serves WebSocket, Vision (`/GV`), MCP (`/mcp`), `/status`.
- Every exposed **static** method is also an MCP tool. Instance methods are not.
- Public signatures: primitives, strings, plain models, language arrays only. No `List<T>`,
  `dict`, `tuple`, maps, generics, callbacks, `CancellationToken`. Python `dict`/`tuple` hints
  fail generation (HTTP 422). Dates as ISO-8601 strings, IDs as strings.
- No built-in invocation auth, retries or timeouts. Browser WebSockets cannot set custom
  headers. Pass credentials as a method parameter and validate in the Receiver.
- Next.js: Graft only in client components (`"use client"`, call in `useEffect`) plus the
  documented `next.config` (`serverExternalPackages`, `node:` prefix webpack replacement).
- After a Graft call script, call `process.exit(0)` or the connection stays open.

## Experimentally verified (Gateway v1.5.2, Node Receiver, 2026-12-05)

Observed in our tests only; not a claim about other versions or every Receiver. Evidence:
`docs/INTEGRATION_PROOF.md` sections 4-6.

- **Graft A Callers of async Receiver methods: `GraftConfig.stateless = false`.** With
  `stateless = true`, every `async` Receiver method (plain JS and TypeScript) returned an
  `InvocationContext` handle instead of its value; sync methods worked. With `stateless = false`,
  async methods returned their values.
- **Graft B (Node to Python): `stateless = true` is acceptable** while the Python methods are
  synchronous.
- **Return strings or numbers, not objects.** Plain JS object returns (sync or async) arrived as
  an `InvocationContext` handle over Graft A in both `stateless` modes, and as
  `<unsupported value>` over MCP. Structured results are returned as JSON strings and parsed by
  the Caller. This overrides "plain models" above for Node Receivers until shown otherwise.
- MCP completes async methods in either mode.
- Run `gg` from a directory **outside the repo**: it extracts ~190 MB into `./.graftcode/`.
  Hosting form used: `gg --runtime nodejs --modules <entry.js> --types <Class> --port N --httpPort M`.
- The Graft SDK retried a failed WebSocket send once (`maxAttempts: 2`); non-idempotent calls
  must tolerate a repeat.
- **Gateway's embedded Node 22.18 has no ICU** (Hour 3): `\p{...}` regexes fail at module load;
  Prisma 7 queries fail with `ERR_NO_ICU` unless `services/api/src/gateway-runtime.ts` is the
  Receiver's first import. Prisma generator uses `moduleFormat = "cjs"`.
- Graft A into an existing npm project: use a **scoped** registry
  (`npm install --allow-remote=all --@graft:registry=<printed URL> <package>`); a plain `--registry`
  re-resolves every dependency on grft.dev and fails. Require a Graft by package name, never by path.
- If `GC_PROJECT_KEY` is set in the shell, start `gg` with `env -u GC_PROJECT_KEY` (Gate 0 waiver).
- TypeScript Receiver (TypeScript 7.0.2, scratchpad test): generated types are more precise
  (`Promise<string>` instead of `Promise<unknown>`; parameters still `unknown`). Types were
  exposed only when the compiled CommonJS used `export = { ClassName }` (emits
  `module.exports = {...}`); tsc's default `exports.ClassName = ...` exposed no types. The
  Gateway expects a `package.json` next to the compiled entry file. TypeScript improves generated
  types but was **not** the cause of, or the fix for, the async issue.

## Architecture in one paragraph

Resident flows reach the **public** Gateway via Graft A (planned from the browser; implemented
in Hour 3 from the Next.js server: Server Action / Server Components → Graft A → `PublicApi`,
so the browser holds no Graft and the web app needs no `DATABASE_URL`). Admin
actions run on the **Next.js server** after a cookie session check and call the **admin**
Gateway via Graft C with a server-held `serviceKey`. The Node API (Receiver) calls the **Python
AI** Gateway via Graft B. A separate **MCP** Gateway exposes read-only admin tools. All three
Node surfaces are the same built module started with different `--types`.

## Layout and commands

```
apps/web  services/api  services/ai  spikes/hour0  infra  scripts  docs
```

Ports: public 4001, admin 4002, mcp 4003, ai 4101 (`--httpPort` = port + 10), web 3000,
Postgres 5433 (project-local; 5432 is taken by a system Postgres). Commands will be added here as each service lands; do not guess them.

Verified so far (run from the repo root unless noted):

- Local database: `pg_ctl -D .data/postgres -l .data/postgres.log -o "-p 5433 -c listen_addresses=localhost -k $PWD/.data" -w start`
  and `pg_ctl -D .data/postgres stop`. `services/api/.env` (gitignored, mode 600) holds `DATABASE_URL`.
- `services/api`: `npm run prisma:validate`, `npm run prisma:generate`, `npm run prisma:migrate`,
  `npm run typecheck`, `npm run build:receiver` (CommonJS Receiver in `dist/src/receiver.js`),
  `npm run smoke:reports`, `npm run smoke:analysis` (create and delete their own `smoke-test*`
  rows; need the local database and the Python Gateway on 4101).
- Public Gateway (PublicApi), from a directory **outside the repo**, with `DATABASE_URL` in its env:
  `(set -a; . <repo>/services/api/.env; set +a; env -u GC_PROJECT_KEY gg --runtime nodejs --modules <repo>/services/api/dist/src/receiver.js --types PublicApi --port 4001 --httpPort 4011)`.
  Optional env: `AI_GATEWAY_WS` (default `ws://localhost:4101/ws`), `AI_TIMEOUT_MS` (8000).
- `apps/web`: `npm run build`, `npm run lint`, `npm start` (port 3000). Set `NEXT_TELEMETRY_DISABLED=1`.
  Since Hour 3 the Next.js server does **not** need `DATABASE_URL`: it calls the public Gateway
  through Graft A (`PUBLIC_API_WS`, default `ws://localhost:4001/ws`; `PUBLIC_API_TIMEOUT_MS`).

## Conventions

- TypeScript strict; Python 3.11+; Node 22+.
- Keep Prisma/DB/HTTP types off every Receiver public signature.
- Public views never include reporter PII.
- Record every Gate 1 decision in the decision log of `docs/IMPLEMENTATION_PLAN.md`.
