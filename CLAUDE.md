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
  `GraftConfig.host = "ws://host:port/ws"` and `GraftConfig.stateless = true` **before** the
  first call. npm Grafts use camelCase method names. Calls are async (`await`).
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

## Architecture in one paragraph

Browser (Next.js client) calls the **public** Gateway via Graft A for resident flows. Admin
actions run on the **Next.js server** after a cookie session check and call the **admin**
Gateway via Graft C with a server-held `serviceKey`. The Node API (Receiver) calls the **Python
AI** Gateway via Graft B. A separate **MCP** Gateway exposes read-only admin tools. All three
Node surfaces are the same built module started with different `--types`.

## Layout and commands

```
apps/web  services/api  services/ai  spikes/hour0  infra  scripts  docs
```

Ports: public 4001, admin 4002, mcp 4003, ai 4101 (`--httpPort` = port + 10), web 3000,
Postgres 5432. Commands will be added here as each service lands; do not guess them.

## Conventions

- TypeScript strict; Python 3.11+; Node 22+.
- Keep Prisma/DB/HTTP types off every Receiver public signature.
- Public views never include reporter PII.
- Record every Gate 1 decision in the decision log of `docs/IMPLEMENTATION_PLAN.md`.
