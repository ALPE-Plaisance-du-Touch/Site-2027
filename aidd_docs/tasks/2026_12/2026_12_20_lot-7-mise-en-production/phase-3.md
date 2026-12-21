---
status: in-progress
---

# Instruction: Audits

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── audits/ ✅
│   │   ├── securite.md ✅
│   │   ├── accessibilite.md ✅
│   │   └── performance.md ✅
│   ├── objectifs-techniques.md ✏️
│   └── pages-legales/accessibilite.md ✏️
└── src/ ✏️
```

`src/` changes by the findings fixed, each in its own pull request.

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | dev-j at the head of `dev-j`, with Umami | Ready | system |
| Happy path | Security review of the code, the dependencies and the headers of dev-j | A report ranked by severity; every high finding fixed, the others accepted by Julien or planned | cli |
| Happy path | Keyboard review of every public template and of one list and one form of each back-office area, at 320 px and 1280 px | Each RGAA criterion checked: compliant, not compliant with its page, or not applicable | browser |
| Happy path | Julien reads the same pages with a screen reader | His findings join the report | browser |
| Happy path | Lighthouse on dev-j, every public template, phone and desktop | Scores and weights within `lighthouserc.json`, recorded | cli |
| Edge case | A finding needs a decision or more than the lot | Listed with its owner, not hidden | cli |

## Tasks to do

### `1)` Security

> No known flaw goes to production.

1. Audit the code (access rules, inputs, tokens, uploads, secrets, CSP and headers), `pnpm audit` of the three packages, and the headers dev-j sends.
2. Fix the high findings; `docs/audits/securite.md` keeps the findings, their fixes and what Julien accepts.

### `2)` Accessibility

> The statement says what was measured.

1. Review the pages above with the keyboard and the RGAA criteria; Julien's screen reader pass.
2. Fix what blocks a task; `docs/audits/accessibilite.md` keeps the grid.
3. The statement takes the measured rate and the remaining barriers.

### `3)` Performance

> The public pages hold their budgets outside this computer.

1. Lighthouse on dev-j, every public template; results in `docs/audits/performance.md` and `objectifs-techniques.md`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | No high finding left open; `pnpm audit` reports nothing high; dev-j sends the expected headers |
| 2 | Every criterion has a verdict; the statement gives the measured rate; no blocking barrier left on a task a visitor or a volunteer must do |
| 3 | Every public template is within budget on dev-j |
