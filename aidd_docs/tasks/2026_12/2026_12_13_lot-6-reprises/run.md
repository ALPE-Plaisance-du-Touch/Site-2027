# Run: Lot 6, migrations

## Run 1

- Head: `9e70c3d`
- Left: tag `v0.6.0` points to this head. The redirect of 6.3 was added and deleted through the API with an administrator's session, not through the screen, which the browser tests cover. The channels were checked by counts in the database, not through the channels API. The NocoDB rehearsal read a twin base with invented rows, never the real one: the real run belongs to the go-live (lot 7). Not tested: a screen reader.

| Task | Validation | Result |
| ---- | ---------- | ------ |
| 1.1 | Store and check redirects: criterion of the phase | Held at delivery, merged with green CI in pull request #59 |
| 1.2 | Serve them through the API: criterion of the phase | Held at delivery, merged with green CI in pull request #59 |
| 1.3 | Answer them before any rendering: criterion of the phase | Held at delivery, merged with green CI in pull request #59 |
| 1.4 | Screen « Redirections »: criterion of the phase | Held at delivery, merged with green CI in pull request #59 |
| 1.5 | Check it: criterion of the phase | Held at delivery, merged with green CI in pull request #59 |
| 2.1 | Two new scopes: criterion of the phase | Held at delivery, merged with green CI in pull request #60 |
| 2.2 | Historical memberships: criterion of the phase | Held at delivery, merged with green CI in pull request #60 |
| 2.3 | Internal events and dismissed pairs: criterion of the phase | Held at delivery, merged with green CI in pull request #60 |
| 2.4 | Pause the jobs: criterion of the phase | Held at delivery, merged with green CI in pull request #60 |
| 2.5 | Check and document: criterion of the phase | Held at delivery, merged with green CI in pull request #60 |
| 3.1 | A package beside the two apps: criterion of the phase | Held at delivery, merged with green CI in pull request #61 |
| 3.2 | What every run shares: criterion of the phase | Held at delivery, merged with green CI in pull request #61 |
| 3.3 | A rehearsal database: criterion of the phase | Held at delivery, merged with green CI in pull request #61 |
| 3.4 | Document it: criterion of the phase | Held at delivery, merged with green CI in pull request #61 |
| 4.1 | Read and convert: criterion of the phase | Held at delivery, merged with green CI in pull request #62 |
| 4.2 | Files: criterion of the phase | Held at delivery, merged with green CI in pull request #62 |
| 4.3 | Contents: criterion of the phase | Held at delivery, merged with green CI in pull request #62 |
| 4.4 | Redirects: criterion of the phase | Held at delivery, merged with green CI in pull request #62 |
| 4.5 | Rehearse: criterion of the phase | Local and dev-j runs, reports as counts in pull requests #62 and #64; the shared rate limit of public reads fixed in #63 |
| 5.1 | Read NocoDB: criterion of the phase | Held at delivery, merged with green CI in pull request #65 |
| 5.2 | Years, people and memberships: criterion of the phase | Held at delivery, merged with green CI in pull request #65 |
| 5.3 | Team, lists and meetings: criterion of the phase | Held at delivery, merged with green CI in pull request #65 |
| 5.4 | Duplicates and channels: criterion of the phase | Held at delivery, merged with green CI in pull request #65 |
| 5.5 | Rehearse locally: criterion of the phase | Twin NocoDB base with invented rows, two runs on `alpe_reprise` (the second created nothing), jobs on without merging a dismissed pair, screens read as in NocoDB; `alpe_reprise` dropped; closed in #67 and #68 |
| 6.1 | Close the lot: versions, runbook, memory, `reprises/RETRAIT.md`: criterion of the phase | 0.6.0 everywhere; every file a search for `reprises` or `import:write` finds outside `reprises/` and `aidd_docs/tasks/` is listed in the sheet; pull request #69 |
| 6.2 | `pnpm check`, `pnpm test:e2e`, `pnpm test:performance`: criterion of the phase | Exit 0 each; `test:e2e` failed once on an `ECONNRESET` in a cleanup, then passed (364) |
| 6.3 | Check dev-j: health, former addresses, a redirect, `media:write`, a historical field, tag: criterion of the phase | `/api/health` 0.6.0 and `9e70c3d`; a post, a page, a category, a tag, a school, an event, a place and a file answer 301 to a page that answers 200; a redirect added answered 301 after 155 s and was gone 303 s after its deletion (written through the API, so seen after the cache); a file sent with `media:write` gave 201, then deleted; a status without `import:write` gave 403 `import_only`; both tokens revoked; `v0.6.0` points to `9e70c3d` |
