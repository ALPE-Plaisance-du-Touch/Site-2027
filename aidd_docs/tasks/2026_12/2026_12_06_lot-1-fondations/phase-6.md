---
status: pending
---

# Instruction: Tailwind and sign-in page

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CLAUDE.md ✏️
├── docs/
│   └── architecture.md ✏️
└── src/
    └── frontend/
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        ├── postcss.config.mjs ✅
        └── src/
            ├── app/
            │   ├── globals.css ✏️
            │   ├── layout.tsx ✏️
            │   ├── layout.module.css ❌
            │   ├── page.tsx ❌
            │   ├── page.module.css ❌
            │   ├── (site)/ ✅
            │   └── connexion/
            │       ├── layout.tsx ✅
            │       ├── page.tsx ✅
            │       ├── actions.ts ✅
            │       ├── confirmer/
            │       │   └── page.tsx ✅
            │       └── google/
            │           └── route.ts ✅
            ├── components/
            │   └── ui/
            │       ├── Button.tsx ✅
            │       ├── Callout.tsx ✅
            │       └── Input.tsx ✅
            ├── lib/
            │   └── api.ts ✅
            └── styles/
                └── theme.css ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Start the production build with demo accounts; capture the home page before the change | Reference screenshots at 320 and 1280 px | browser |
| Happy path | Ask for a link, open it from Mailpit, press the button | Session cookie set, redirect to `/admin` (built in phase 7) | browser |
| Happy path | Do the same with JavaScript off | Same result | browser |
| Edge case  | Enter an unknown address | Same confirmation message as a known one | browser |
| Edge case  | Open the link page without pressing the button | The link still works afterwards | browser |
| Edge case  | Use a link twice | Sign-in page with a clear message and the form ready | browser |
| Edge case  | Load the page with Google not configured | No Google button and no separator | browser |
| Teardown   | Clear cookies | Signed out | browser |

## Wireframe

```txt
┌──────────────────────────────────────┐
│ (1) Logo                             │
│ (2) Title · one-sentence explanation │
│ (3) Message: sent, or error          │
│ (4) E-mail address [______________]  │
│     [ Recevoir un lien de connexion ]│
│ ──────────────── ou ──────────────── │
│ (5) [ Continuer avec Google ]        │
│ (6) Help for member parents          │
│ (7) ← Back to the site               │
└──────────────────────────────────────┘
┌──────────────────────────────────────┐
│ (8) Logo · Title                     │
│ (9) [ Me connecter ]                 │
└──────────────────────────────────────┘
```

1. Logo: the official 1987 one.
2. Title: page heading and how sign-in works.
3. Message: announced to screen readers, shown only after an action.
4. Form: one labelled field, its error attached, one button.
5. Google: shown only when configured.
6. Help: place reserved by the mock-up, left out in this lot since parents cannot sign in before lot 5.
7. Back: returns to the home page.
8. Confirmation page: opened from the e-mail.
9. Button: uses the single-use link.

## Tasks to do

### `1)` Move to Tailwind

> Utilities produce design system values and nothing else.

1. Install Tailwind 4 and its PostCSS plugin.
2. In `theme.css`, remove the default theme, then map colours, spacing, radii, shadows, fonts and text sizes to the existing variables with `@theme inline`. Map text colours under `--color-*` with names that differ from the sizes (`--text-body` becomes `--color-body`), and check that no mapping refers to itself.
3. Import `foundations.css` in the base layer: left outside a layer, its `h1` or `a` rules would win over every utility.
4. Leave `tokens.css` untouched.

### `2)` Convert the existing pages

> The home page looks the same without CSS Modules.

1. Move the home page to `(site)/page.tsx`, with a `(site)/layout.tsx` that holds the main area, so the administration can have its own.
2. Keep the skip link and `connection()` in the root layout.
3. Delete the CSS Modules.

### `3)` Build the first components

> Accessible server components, reused by the administration.

1. Write `Button`, `Input` and `Callout` from the design system sources, with hover and focus in CSS and inline SVG icons.
2. Attach errors and hints to their field; keep main actions at least 44 px high.

### `4)` Call the API from the server

> One place handles cookies, client address and errors.

1. In `api.ts`, forward the session cookie and `X-Forwarded-For`, and set `Origin` to the public address.
2. Never cache an authenticated answer. Pass `Set-Cookie` back to the browser.

### `5)` Build the sign-in pages

> Sign-in works in plain HTML.

1. Give `/connexion` a layout with the main area targeted by the skip link. Its form runs on a Server Action, then redirects to the confirmation message.
2. `/connexion/confirmer`: a form that sends the token to the verification route on the same origin.
3. `/connexion/google`: a plain link to a route that starts Google, because `form-action 'self'` may block a form that redirects to another site.
4. Translate error codes into French sentences; exclude these pages from search engines.
5. Leave out « Écrivez-nous » until the contact page exists.

### `6)` Update the project rules

> The instructions match the code.

1. In `CLAUDE.md`, replace the CSS Modules remark with the Tailwind rules; update the « Styles » row of `docs/architecture.md`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The primary background utility gives the token's colour; a colour from Tailwind's own palette produces nothing |
| 2 | The home page matches its reference screenshots at 320 and 1280 px |
| 3 | Keyboard focus is visible; a field error is announced |
| 4 | Two visitors behind the frontend have separate rate limits |
| 5 | The full journey works with JavaScript off and no CSP error in the production build |
| 6 | Neither document describes the code as using CSS Modules |
