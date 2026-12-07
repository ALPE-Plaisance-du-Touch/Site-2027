---
status: pending
---

# Instruction: Rights, audit log and accounts API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CLAUDE.md ✏️
├── docs/
│   └── architecture.md ✏️
└── src/
    └── backend/
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/ ✏️
        └── src/
            ├── app.ts ✏️
            ├── app.test.ts ✏️
            ├── index.ts ✏️
            ├── auth/
            │   ├── auth.ts ✏️
            │   ├── access.ts ✅
            │   └── access.test.ts ✅
            ├── audit/
            │   ├── audit.ts ✅
            │   └── audit.test.ts ✅
            ├── retention/
            │   ├── retention.ts ✅
            │   └── retention.test.ts ✅
            ├── seed/
            │   └── first-admin.ts ✏️
            └── routes/
                ├── health.ts ✏️
                ├── auth.ts ✏️
                ├── session.ts ✏️
                ├── accounts.ts ✅
                ├── accounts.test.ts ✅
                ├── audit-log.ts ✅
                └── audit-log.test.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Create one account per role | Four callers: anonymous, reader, editor, administrator | system |
| Happy path | The administrator creates an editor, then reads the log | 201, and one line with author, action, object and summary | api |
| Edge case  | Each caller calls each accounts and log route | 401 anonymous, 403 reader and editor, success for the administrator | api |
| Edge case  | Register a route with no access rule | The application does not start and names the route | system |
| Edge case  | Make a write fail after its audit line | Neither the change nor the line exists | system |
| Edge case  | Demote, disable or delete the last active administrator | 409, nothing changed | api |
| Edge case  | Update or delete a recent audit line in SQL | The database refuses | system |
| Teardown   | Truncate the test tables | Empty tables; the trigger covers updates and deletes, not `TRUNCATE` | system |

## Tasks to do

### `1)` Deny by default

> No route is reachable without a stated rule.

1. Require `config.access` on every route: `public`, or a minimum role; stop at startup when it is missing.
2. Check it before the handler, from the role in the database, with each role including the previous one.
3. Put the rights of an account in one function, where lots 2 and 5 will add the rights derived from mandates and memberships.
4. Add the rule to the existing routes, including the OpenAPI one and the test route of `app.test.ts`.

### `2)` Record every write

> A change and its trace exist together or not at all.

1. Add `AuditLog`: date, author type (account, token, system) and identifier, action, object type and identifier, French summary, changed fields.
2. Add the append-only trigger to the migration: no update, and delete only after 3 years.
3. Provide one transaction helper for writes; it rolls back when no line was recorded.
4. Keep names and e-mail addresses out of summaries and changed fields.
5. Record sign-outs and the creation of the first administrator. Record a sign-in before better-auth creates the session, and refuse the session if that fails.

### `3)` Manage accounts

> An administrator controls access without the database.

1. List with search and filters on role and status, paginated; read; create; update name, e-mail and role; export one account's data as JSON; disable; enable; delete a disabled account.
2. Make the role mandatory at creation, and the e-mail unique regardless of case.
3. Close the sessions of an account when it is disabled or its e-mail changes; in the second case, also remove its Google link and pending sign-in links.
4. Protect the last active administrator, also against two simultaneous requests.

### `4)` Read the log

> An administrator answers « who did what, when ».

1. List newest first, paginated, with filters on period, author, action and object type.
2. Resolve the author's name when reading; show a deleted account as such.

### `5)` Apply retention

> Nothing created in this lot outlives its period.

1. At startup, then daily: delete expired sessions and links, delete audit lines older than 3 years, disable accounts unused for 2 years, delete them one year later.
2. Count from creation when an account never signed in; never disable the last active administrator.
3. Record one system line for each account disabled or deleted.

### `6)` Document the rules

> The next lots apply them without reading the code.

1. Add to `docs/architecture.md` the decisions on mandatory access rules and the audit log.
2. Add both by-design rules to `CLAUDE.md`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A route without a rule prevents startup; the role and route table of the tests passes in full |
| 2 | A failed write leaves no line; a write that records nothing is rolled back; SQL `UPDATE` on the log fails |
| 3 | A disabled account loses access at once; after an e-mail change, only the new address signs in; the export holds every stored field about the person, without secrets; two simultaneous demotions leave one administrator |
| 4 | Each filter narrows the list; lines of a deleted account show no name or address |
| 5 | With the clock moved forward, due rows are gone and the others remain |
| 6 | `docs/architecture.md` and `CLAUDE.md` state both rules |
