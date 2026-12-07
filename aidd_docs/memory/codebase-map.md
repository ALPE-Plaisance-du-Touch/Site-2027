# Codebase Map

## Areas

- `src/backend/src/routes/`: one Fastify plugin per resource, registered under `/api` in `src/backend/src/app.ts`.
- `src/backend/src/mcp/`: the MCP server; it replays calls through the routes and holds no access rule.
- `src/frontend/src/proxy.ts`: runs before every page to set the security policy; it is not the API relay.
- `src/frontend/src/styles/`: the copied design tokens, and the foundations the site adds to them.
- `design-system/`: visual reference synced from a Claude artifact, never built or imported.

## Entry points

| Deliverable | Starts at | Local command, from the root |
| --- | --- | --- |
| API | `src/backend/src/index.ts` | `pnpm dev:backend` |
| Site and back-office | `src/frontend/src/app/layout.tsx` | `pnpm dev:frontend` |
