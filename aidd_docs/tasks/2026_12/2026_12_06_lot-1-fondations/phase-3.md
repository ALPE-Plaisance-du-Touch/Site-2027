---
status: pending
---

# Instruction: Passwordless authentication

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── backend/
        ├── .env.example ✏️
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        └── src/
            ├── app.ts ✏️
            ├── config.ts ✏️
            ├── client-address.ts ✅
            ├── client-address.test.ts ✅
            ├── logging.ts ✅
            ├── logging.test.ts ✅
            ├── auth/
            │   ├── auth.ts ✅
            │   ├── session.ts ✅
            │   └── origin.ts ✅
            ├── mail/
            │   ├── mailer.ts ✅
            │   └── sign-in-email.ts ✅
            ├── routes/
            │   ├── auth.ts ✅
            │   ├── auth.test.ts ✅
            │   └── session.ts ✅
            ├── seed/
            │   ├── first-admin.ts ✅
            │   ├── first-admin.test.ts ✅
            │   └── demo.ts ✅
            └── testing/
                └── test-app.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Seed the first administrator | One active `ADMIN` account | cli |
| Happy path | Ask for a link, use its token, call `GET /api/session` | Session cookie set, then the account and its role | api |
| Happy path | Return from a stubbed Google with the address of an active account | Session opened on that account | api |
| Edge case  | Ask for a link with an unknown or disabled address | Same status and body as a known address, no e-mail sent | api |
| Edge case  | Reuse a link, or use an expired one | Redirect to the sign-in page with an error, no cookie | api |
| Edge case  | Google returns an address with no account | No account created, no session | api |
| Edge case  | Disable the account behind an open session | The next request is anonymous | api |
| Edge case  | Write with a foreign or missing `Origin` | 403, nothing written | api |
| Edge case  | Exceed the sign-in limit, per client then per address | 429, the same for known and unknown addresses | api |
| Teardown   | Sign out | The old cookie no longer opens a session | api |

## Tasks to do

### `1)` Send e-mails

> The backend sends through any SMTP server.

1. Add `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`; install nodemailer 10.6.1.
2. Pass the mailer to `buildApp`, so tests read what was sent.
3. Write the sign-in e-mail in French, text and HTML, with no remote image. Its link opens `/connexion/confirmer`, not the API.

### `2)` Configure better-auth

> Two ways in, no way to register.

1. Install better-auth 1.7.29. Add `AUTH_SECRET` (32 characters minimum; refuse the example value in production) and optional `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, valid only together.
2. Magic link: `disableSignUp`, hashed token, 15 minutes.
3. Send only to an active account, and do not wait for delivery before answering, so timing reveals nothing. Log a delivery failure without the address.
4. Google: enabled only when configured, `disableSignUp`, no Google token kept.
5. Declare `role` as a field that no request can set. Refuse a session to a disabled account and record `lastLoginAt`.
6. Sessions last 7 days without renewal (`disableSessionRefresh`): a page being rendered cannot set a cookie.
7. Cookie `HttpOnly`, `SameSite=Lax`, and `Secure` when the public address is HTTPS.

### `3)` Expose only the needed routes

> better-auth's other endpoints stay unreachable.

1. Declare with schemas: request a link, verify it, start Google, Google callback, sign out. No wildcard.
2. Add `GET /api/session` (name, e-mail, role, or 401) and `GET /api/auth/methods` (whether Google is available).
3. Resolve the session on each request, then read role and status from the database.

### `4)` Protect sign-in and writes

> Cross-site requests, brute force and log leaks are covered.

1. Require the public origin on every write.
2. Add `TRUST_PROXY_HOPS` (0 by default) and turn it into a trust function that also checks that the peer is a private address, as the DevFest `trustProxyHops` does. Fastify ignores a plain number.
3. Limit sign-in by client and by address with `@fastify/rate-limit`; turn off better-auth's own limiter.
4. Log the path without its query, and no client address: queries carry sign-in tokens and, later, searched names.

### `5)` Create the first accounts

> An empty environment can be entered, once, without touching the database.

1. `first-admin.ts`: when no administrator exists, create one from `FIRST_ADMIN_EMAIL`. Otherwise do nothing.
2. `demo.ts`: one `example.org` account per role, one disabled. Refuse to run without `DEMO_DATA=true`.
3. Create accounts with `emailVerified` true: there is no password to take over, and Google linking needs it.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The local sign-in e-mail appears in Mailpit, readable as plain text |
| 2 | Unknown, disabled and known addresses get the same answer; only the active account receives an e-mail; a role sent in a request is ignored |
| 3 | `POST /api/auth/sign-up/email` and `POST /api/auth/update-user` answer 404; a role changed in the database applies to the next request |
| 4 | A write from another origin answers 403; with one trusted hop, two forwarded addresses have separate limits; captured logs hold no token, query or address |
| 5 | Running the first-administrator seed twice leaves one administrator; the demo seed refuses to run without its variable |
