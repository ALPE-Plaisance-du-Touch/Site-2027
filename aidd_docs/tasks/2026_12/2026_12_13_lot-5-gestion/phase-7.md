---
status: done
---

# Instruction: Messaging channels API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── modele-donnees.md ✏️
│   └── regles-metier-workflows.md ✏️
└── src/
    └── backend/
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/<date>_channels/ ✅
        └── src/
            ├── app.ts ✏️
            ├── auth/
            │   ├── scopes.ts ✏️
            │   └── access.test.ts ✏️
            ├── channels/ ✅
            │   ├── channels.ts ✅
            │   └── populations.ts ✅
            ├── routes/
            │   ├── channels.ts ✅
            │   └── channels.test.ts ✅
            └── seed/demo.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | A token with `channels:read` and `channels:write`, demonstration communities and channels | Ready | api |
| Happy path | Read the followed channels; look up a phone for « Adhérents », « CA », « Bureau », « Têtes de liste » | Conform or not, the reason and the guardian, from memberships, mandates and lists of the year | api |
| Happy path | Write a channel's counters, upsert gaps and requests by their keys twice | Same rows, updated | api |
| Happy path | Read the guardians to invite, then mark them invited | Only members with a valid phone never invited, one per phone; then none | api |
| Edge case  | A token without the scope, a session of an editor | Refused | api |
| Teardown   | None: tests run on their own database | — | — |

## Tasks to do

### `1)` Data

> The four notions of the existing base.

1. `Community`, `Channel`, `ChannelRequest`, `ChannelGap` with the fields of `modele-donnees-existant.md`, linked to guardians.

### `2)` API for the workflows

> Synthesis b of `regles-metier-workflows.md`, no rule of workflows 5 to 8.

1. Every read and write of synthesis b under `/api/channels`, opened by the scopes `channels:read` and `channels:write`, batched where the workflows write many rows: followed channels, population lookup from memberships, mandates and lists of the year, gaps of a channel, request history of a person on a channel, guardians to invite, the current year with its membership link; counters, gaps and requests by their keys, invitation dates.
2. Gap notifications as data only: the workflow writes the step reached and the result of each message and removal, and reads them back; the site computes no due step, rule 20 staying in the workflow (section e).

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Each request and gap is unique by its key |
| 2 | Every read and write of synthesis b answers through a token, gap notifications included as stored data, and no route returns more than the phone, the guardian's identifier and name it needs |

- The routes need an administrator's rights as well as the scope: the workflows' token is made by an administrator, and no other account reads these data.
- Channels and communities are created by the workflows' synchronisation; a channel's population, request handling and monitoring are set through the API, there being no screen.
- A request is one row per channel and requester, updated, with its count of earlier requests, as in the existing base.
- The 12-month retention of requests and gaps comes with phase 8.
