# Run: Lot 1, foundations

## Run 1

- Head: `26ffd3a`
- Left: deployment on push is observed when this run is merged into `dev-j`. The CI workflow was not copied to `main`, which has no code to test yet. Not tested: Google sign-in (no OAuth client), a real SMTP server, a screen reader. Off-site backups and their alerts wait for production.

| Task | Validation | Result |
| ---- | ---------- | ------ |
| 1.1 | Record the scope of lot 1: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 1.2 | Pin the toolchain: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 1.3 | Run the gate in CI: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 1.4 | Automate dependency updates: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 1.5 | Update the memory: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 1.6 | Write and check the version policy: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #1 |
| 2.1 | Provide local services: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 2.2 | Extend the configuration: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 2.3 | Set up Prisma: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 2.4 | Connect the application: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 2.5 | Test against a real database: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 2.6 | Document the setup: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #2 |
| 3.1 | Send e-mails: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #3 |
| 3.2 | Configure better-auth: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #3 |
| 3.3 | Expose only the needed routes: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #3 |
| 3.4 | Protect sign-in and writes: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #3 |
| 3.5 | Create the first accounts: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #3 |
| 4.1 | Deny by default: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 4.2 | Record every write: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 4.3 | Manage accounts: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 4.4 | Read the log: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 4.5 | Apply retention: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 4.6 | Document the rules: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #4 |
| 5.1 | Issue tokens: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #5 |
| 5.2 | Authenticate with a token: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #5 |
| 5.3 | Serve MCP: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #5 |
| 5.4 | Clean up and document: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #5 |
| 6.1 | Move to Tailwind: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 6.2 | Convert the existing pages: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 6.3 | Build the first components: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 6.4 | Call the API from the server: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 6.5 | Build the sign-in pages: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 6.6 | Update the project rules: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #6 |
| 7.1 | Build the frame: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #7 |
| 7.2 | Build the shared pieces: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #7 |
| 7.3 | Accounts: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #7 |
| 7.4 | API tokens: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #7 |
| 7.5 | Audit log: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #7 |
| 8.1 | Automate the journeys: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #8 |
| 8.2 | Automate accessibility: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #8 |
| 8.3 | Measure performance: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #8 |
| 8.4 | Wire and document: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #8 |
| 9.1 | Build the images: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #9 |
| 9.2 | Compose the environments: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #9 |
| 9.3 | Back up and restore: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #9 |
| 9.4 | Check the images in CI: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #9 |
| 9.5 | Write the deployment guide: criterion of the phase, checked when it was delivered | Held at delivery, merged with green CI in pull request #9 |
| 10.1 | DNS lookups, GitHub rules of `main`, Dependabot runs | Both names give the server; the configuration file is valid and the five update jobs started; `main` requires a pull request and five green checks. No direct push was attempted |
| 10.2 | Coolify deployment, webhook deliveries | First deployment, started by hand, serves the commit of `dev-j`; GitHub deliveries answer 200 |
| 10.3 | Playwright and MCP client on the public address | Four accounts behave by role, `Secure` cookie, no browser error or outside request; MCP limited to its scope and refused after revocation; forged addresses get 429; indexing refused; backend and database ports closed |
| 10.4 | Reading of the documents | Current state, dev-j, branch protection and Dependabot described |
| 10.5 | `pnpm check`, `pnpm test:e2e` | Both exit with 0, 53 browser tests |
