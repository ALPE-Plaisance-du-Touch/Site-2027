---
status: pending
---

# Instruction: API tokens and MCP server

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── architecture.md ✏️
└── src/
    └── backend/
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/ ✏️
        └── src/
            ├── app.ts ✏️
            ├── auth/
            │   ├── access.ts ✏️
            │   ├── origin.ts ✏️
            │   ├── scopes.ts ✅
            │   └── api-token.ts ✅
            ├── mcp/
            │   ├── catalog.ts ✅
            │   └── server.ts ✅
            ├── retention/
            │   ├── retention.ts ✏️
            │   └── retention.test.ts ✏️
            └── routes/
                ├── accounts.ts ✏️
                ├── audit-log.ts ✏️
                ├── api-tokens.ts ✅
                ├── api-tokens.test.ts ✅
                ├── mcp.ts ✅
                └── mcp.test.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | An administrator creates a token with `audit:read` | The token is shown once | api |
| Happy path | An MCP client lists the routes, then reads the log | Only the log route is listed; its content is returned | api |
| Edge case  | Call the accounts route with that token, directly and over MCP | 403 both ways | api |
| Edge case  | Use an expired, revoked or altered token | 401 | api |
| Edge case  | Demote or disable the token's owner | The next call is refused | api |
| Edge case  | Create a token or an account with a token | 403 | api |
| Edge case  | Call a route without a scope over MCP, with an encoded path | Refused | api |
| Teardown   | Revoke the token | It no longer works; its log lines remain | api |

## Tasks to do

### `1)` Issue tokens

> A program gets limited, dated access.

1. Add `ApiToken`: label, owner, scopes, creation, mandatory expiry (one year at most), last use, revocation, visible prefix, SHA-256 hash of a 32-byte random secret.
2. Create, list and revoke, for a signed-in administrator only. Return the secret at creation and never again.
3. Record creation and revocation in the audit log.

### `2)` Authenticate with a token

> A token does what its scopes and its owner's role both allow.

1. Keep a closed list of scopes: `accounts:read` and `audit:read` in this lot. A route without a scope refuses every token, except `/api/mcp`, declared with its own `token` access value: any valid token, no session, absent from the catalogue.
2. Accept `Authorization: Bearer`; compare hashes in constant time; reject a request that carries both a session cookie and a token.
3. Skip the origin check for token requests only.
4. Attribute writes to the token in the audit log; refresh the last use at most once a minute.

### `3)` Serve MCP

> An agent uses the same routes with the same rights.

1. Install `@modelcontextprotocol/server` 2.4.0 and `@modelcontextprotocol/node` 2.1.2, the versions the DevFest runs, plus `@modelcontextprotocol/client` 2.4.0 for tests, and prove a connection with a real MCP client before building on them.
2. `POST /api/mcp`, stateless, token required; 405 on other methods.
3. Two tools: list the routes open to the token, and call one. The call goes through the application with the same token and client address.
4. Build the catalogue from the routes that declare a scope, with their schemas. Match on the decoded path and limit the response size.

### `4)` Clean up and document

> Dead tokens do not accumulate, and the choice is recorded.

1. Delete tokens one year after expiry or revocation.
2. Add to `docs/architecture.md`: MCP by API token, no OAuth server, how to declare a scope.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The database holds no usable secret; an expiry beyond one year is refused |
| 2 | Scope and role limits both apply; a token cannot manage accounts or tokens |
| 3 | A standard MCP client connects, lists and calls; a refusal over MCP matches the direct API |
| 4 | Old dead tokens are removed and the decision is in `docs/architecture.md` |
