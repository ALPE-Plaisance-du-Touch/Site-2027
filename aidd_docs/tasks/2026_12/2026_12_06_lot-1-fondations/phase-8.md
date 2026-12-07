---
status: pending
---

# Instruction: Browser, accessibility and performance checks

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── .gitignore ✏️
├── package.json ✏️
├── .github/
│   └── workflows/
│       └── browser.yml ✅
├── src/
│   └── frontend/
│       ├── package.json ✏️
│       ├── pnpm-lock.yaml ✏️
│       ├── lighthouserc.json ✅
│       ├── playwright.config.ts ✅
│       └── e2e/
│           ├── sign-in.spec.ts ✅
│           ├── administration.spec.ts ✅
│           ├── accessibility.spec.ts ✅
│           └── support/
│               └── mailpit.ts ✅
├── docs/
│   └── objectifs-techniques.md ✏️
└── aidd_docs/
    └── memory/
        ├── coding-assertions.md ✏️
        └── testing.md ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Start PostgreSQL, Mailpit and both production builds with demo accounts | Both apps answer | system |
| Happy path | Run the browser suite | Sign-in and administration journeys pass | browser |
| Edge case  | Remove a field's label | The accessibility check fails and names the rule | system |
| Edge case  | Add an inline script without a nonce | The journey fails on a CSP error | browser |
| Teardown   | End the job | Reports kept as artifacts, services stopped | system |

## Tasks to do

### `1)` Automate the journeys

> Sign-in and access control are checked as a person uses them.

1. Install Playwright; run Chromium against the production builds, on phone and desktop sizes.
2. Read sign-in links from the Mailpit API.
3. Cover sign-in with and without JavaScript, a used link, refusals by role, account and token management.
4. Fail on any console error, CSP violation or request to another origin.

### `2)` Automate accessibility

> Detectable WCAG 2.1 AA faults block a pull request.

1. Run axe-core on the home page, the sign-in pages and every administration screen.
2. Check that no page scrolls sideways at 320 px.
3. Review keyboard use and a screen reader by hand on the sign-in page, a list and a form, which axe cannot judge.

### `3)` Measure performance

> The targets of `objectifs-techniques.md` are measured, not assumed.

1. Run Lighthouse in mobile mode on the home and sign-in pages: 90 minimum, performance as a warning because shared runners vary.
2. Fail above 200 KB of compressed JavaScript or 500 KB per page.
3. Assert LCP under 2.5 s and CLS under 0.1. INP needs real visits: note it as not measured here.
4. Skip the indexing audit, since only production may be indexed.

### `4)` Wire and document

> The suite runs on pull requests and on demand.

1. Add a separate workflow for pull requests to `dev-j`, `dev` and `main`; keep reports for 7 days.
2. Add a root `test:e2e` script, outside `pnpm check`.
3. Mark the requirements met so far « En place » in `objectifs-techniques.md`; update both memory files.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The suite passes locally and in CI, three times in a row |
| 2 | No axe violation on any listed page; a removed label turns the check red; the manual review leaves no blocking fault |
| 3 | Both pages meet the budget, and exceeding it fails the job |
| 4 | A pull request shows the workflow, and its reports can be downloaded |
