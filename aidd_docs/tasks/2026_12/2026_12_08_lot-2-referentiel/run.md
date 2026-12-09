# Run: Lot 2, shared reference data

## Run 1

- Head: `b43045c`
- Left: tag `v0.2.0` points to this head. The team screen was not compared with mock-up 21 at 1280 px by eye, only by the browser tests. The people and schools offered in the mandate form stop at 100 entries. `/api/session` now returns `guardianId`, a backend change the plan did not list. Not tested: a screen reader.

| Task | Validation | Result |
| ---- | ---------- | ------ |
| 1.1 | Correct the documents: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #17 |
| 1.2 | Store the years: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #17 |
| 1.3 | Expose them: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #17 |
| 2.1 | Store the schools: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #18 |
| 2.2 | Keep them consistent: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #18 |
| 2.3 | Expose them: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #18 |
| 3.1 | Store the people: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #19 |
| 3.2 | Store the mandates: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #19 |
| 3.3 | Manage them: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #19 |
| 4.1 | Link accounts to guardians: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #20 |
| 4.2 | Derive the right: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #20 |
| 4.3 | Provide demonstration data: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #20 |
| 4.4 | Document the rule: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #20 |
| 5.1 | Open the administration by right: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #21 |
| 5.2 | School years: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #21 |
| 5.3 | Schools: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #21 |
| 5.4 | Show them in the audit log: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #21 |
| 6.1 | Show the team: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #22 |
| 6.2 | Manage a mandate: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #22 |
| 6.3 | Manage a person: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #22 |
| 7.1 | Both `package.json` files, `/api/health` on dev-j | Both say 0.2.0; dev-j serves 0.2.0 and commit `b43045c`, `/api/ready` answers ready |
| 7.2 | `pnpm check`, `pnpm test:e2e` from the root | Both exit with 0: 259 backend tests, 100 browser tests |
| 7.3 | Script on the public address: sign-in links read from Mailpit, pages and API called as each account, MCP client with a `reference:read` token | `bureau@example.org` opens « Équipe et mandats » and « Années scolaires » only, the other screens redirect to the refusal page; the token lists and reads schools and years over MCP, gets 403 on the mandates over MCP and HTTP, and 401 once revoked; tag `v0.2.0` points to `b43045c` |
