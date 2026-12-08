# Signup Protection (Signup Hygiene Milestone 1 Design)

## Intent

Reject a scripted or throwaway-address sign-up before an account is created,
without asking any real visitor to do anything extra.

Two independent controls deliver this:

| Control | Where it runs | What it rejects |
| --- | --- | --- |
| Disposable-domain block | A Postgres function that Supabase Auth calls before it creates a user | A sign-up whose email domain is on the disposable list, including a request that skips the form and calls the Auth API directly |
| Invisible captcha | Cloudflare Turnstile in the browser, verified by Supabase Auth | A sign-up, sign-in, or password reset request that carries no valid browser token |

Neither control shows a checkbox, a puzzle, or any other prompt.

## Roadmap context

This spec covers M1 of
[the signup hygiene roadmap](../../roadmaps/2026-12-07-signup-hygiene-roadmap.md).

| Milestone | Scope |
| --- | --- |
| **M1 (this spec)** | Invisible captcha on the auth forms and a server-side block on disposable email domains. |
| M2 | Batch user removal tool. Independent of M1. |
| M3 | Unverified-account lifecycle. Reuses M1's disposable-domain lookup to decide who receives no reminder email. |
| M4 | Read-only reporting access. Independent of M1. |

## Decisions

Every decision below was settled during brainstorming on 2026-12-07 and
approved before this spec was written.

| ID | Decision | Choice |
| --- | --- | --- |
| D1 | Captcha mode | Turnstile's Invisible widget type. No visitor is ever asked to click. A visitor the check cannot verify sees an error and can retry. |
| D2 | Captcha on the local stack | The committed `supabase/config.toml` leaves server-side captcha off. |
| D3 | Captcha in end-to-end tests | The shared fixture stubs Cloudflare's script, so every spec runs the captcha code path with no network call. One spec tagged as third-party proves real rejection on a captcha-enabled stack. |
| D4 | Desktop app | Out of scope. In the desktop shell the forms load no captcha and send no token. Desktop captcha support is tracked as a separate follow-up. |
| D5 | Enforcement mechanism for the domain block | The Supabase Auth "before user created" hook, implemented as a Postgres function. |
| D6 | Domain list storage | A table in the `private` schema, filled by migrations. |
| D7 | Domain list refresh | A script that downloads the upstream list, applies two repository-owned override files, and generates a migration holding only the difference. |
| D8 | Domain matching | Case-insensitive, and a listed domain also blocks its subdomains. |
| D9 | Hook failure | Fail open. If the check itself errors, the sign-up is allowed. |
| D10 | Rejection signal | The hook returns a fixed marker string. The app recognises it and shows translated copy. |
| D11 | Turnstile React binding | `@marsidev/react-turnstile`, the library Supabase's captcha guide uses. |

## Verified facts

Checked on 2026-12-07. The implementation plan rechecks anything marked
"recheck".

| Fact | Source |
| --- | --- |
| The pinned Supabase CLI (2.114.0) accepts `[auth.hook.before_user_created]`. | The CLI's generated config template, and a throwaway config that parsed with the key set. |
| The hook is available on the Free and Pro plans and may be a Postgres function. | Supabase Auth Hooks documentation. |
| The hook runs on `/signup` for a new address, on invites, on OAuth account creation, and on OTP or magic-link sign-ups. It does not run in the admin create-user handler, and it is skipped when the address already has an account. | Supabase Auth server source. |
| The hook runs even when `/signup` is called with a service-role key. | Supabase Auth server source. Captcha is skipped for admin credentials, the hook is not. |
| A Postgres hook that returns `{"error": {"http_code": N, "message": "..."}}` makes the API respond with status `N`, the message verbatim, and the generic error code `unknown`. | Supabase Auth server source. Recheck against the local stack. |
| A Postgres hook has 2 seconds to finish. | Supabase Auth Hooks documentation and server source. |
| Once captcha is enabled, Supabase Auth verifies a token on sign-up, password sign-in, password recovery, resend, OTP, and magic link. Refresh-token requests are exempt. Captcha cannot be limited to sign-up. | Supabase Auth server source. |
| A missing or rejected token returns status 400 with error code `captcha_failed`. | Supabase Auth server source. Recheck against a captcha-enabled stack. |
| Cloudflare's test keys still contact Cloudflare: the browser loads the Turnstile script, and the Auth server posts the token to Cloudflare for verification. | Cloudflare Turnstile testing documentation and Supabase Auth server source. |
| A Turnstile token is valid for 300 seconds and can be verified once. | Cloudflare Turnstile documentation. |
| Production has email confirmation enabled, sign-up open, and only the email provider on. | A read-only request to production's public Auth settings endpoint. |
| The deploy workflows push migrations and edge functions. They never push `supabase/config.toml`. | `.github/workflows/production.yaml` and `staging.yaml`. |
| The deploy workflows pin Supabase CLI 2.98.2, older than the repository's 2.114.0. | The same workflows. Recheck that 2.98.2 parses the hook key. |

## Architecture

### Disposable-domain block

#### Table

`private.disposable_email_domains` holds one lower-case domain per row, with
the domain as the primary key and a check constraint that rejects any value
that is not already lower-case.

It lives in `private` because PostgREST does not serve that schema, so the
list is unreachable through the Data API. It carries no grants.

#### Lookup function

`private.util__is_disposable_email (p_email text) returns boolean` is the
single place that answers "is this address disposable". The hook calls it, and
M3's scheduled job will call it too.

- It derives the domain with the existing `public.util__email_domain`, which
  lower-cases and trims, and returns null for anything that is not a plain
  address.
- A null domain is not disposable. Phone-only accounts have no email.
- It checks the domain and then each parent domain, stopping before the bare
  top-level label. For `a.b.example.com` it checks `a.b.example.com`,
  `b.example.com`, and `example.com`, never `com`.
- It carries the standard function revoke and no grant.

#### Hook function

`public.auth_hook__before_user_created (event jsonb) returns jsonb` is the
function Supabase Auth invokes.

- It reads the address from `event -> 'user' ->> 'email'`.
- A disposable address returns
  `{"error": {"http_code": 400, "message": "disposable_email_not_allowed"}}`.
- Anything else returns `{}`, which lets the sign-up proceed.
- The body is wrapped in an exception handler that raises a warning and
  returns `{}`. A bug or a timeout in the check must never block every
  sign-up, which is the same rule the analytics triggers on `auth.users`
  already follow.
- It is `security definer` with an empty `search_path`, so it can read the
  `private` table without that table or schema granting anything to the Auth
  server's role. This follows the repository's existing pattern for helpers
  that read past the Data API, and differs from Supabase's general advice to
  avoid `security definer` on hooks. The function takes no caller-controlled
  identifiers and runs one indexed lookup, so the usual risk does not apply.
- `EXECUTE` is revoked from `public`, `anon`, `authenticated`, and
  `service_role`, and granted only to `supabase_auth_admin`. The function sits
  in `public` so the Auth server can resolve it, and no Data API role can
  call it.

#### Local configuration

`supabase/config.toml` enables the hook:

```toml
[auth.hook.before_user_created]
enabled = true
uri = "pg-functions://postgres/public/auth_hook__before_user_created"
```

The config change and the migration that creates the function land together.
A local stack started from this config without the migration would fail every
sign-up, so the migration comes first in the plan and both ship in one change.

Seed users and end-to-end users keep working. The seed path triggers the hook
with addresses whose domains are not listed, and end-to-end setup creates
users through the admin API, which does not trigger the hook.

### Domain list data and refresh

#### Source

The list comes from the open-source `disposable-email-domains` project
(`disposable_email_blocklist.conf`), which is published under CC0.

#### Files

All list files live beside the refresh script under
`scripts/db/disposable-email-domains/`:

| File | Owner | Purpose |
| --- | --- | --- |
| `upstream-blocklist.txt` | Generated | The vendored upstream list, with the upstream commit it was taken from recorded in its header comment. |
| `extra-blocked.txt` | Hand-edited | Domains this product blocks that upstream does not list. Starts empty. |
| `exempt.txt` | Hand-edited | Domains this product allows even though upstream lists them. Starts empty. |
| `effective.txt` | Generated | The list the migrations have produced so far: upstream plus extra, minus exempt. |

The override files exist because a refresh would otherwise undo any manual
correction. Without `exempt.txt`, a real customer blocked by an upstream
mistake could only be unblocked until the next refresh.

#### Refresh script

`pnpm db:refresh-disposable-domains` runs the script. It:

1. Downloads the upstream list and rewrites `upstream-blocklist.txt`. A
   `--no-download` flag skips this step, for applying an override edit alone.
2. Computes the new effective list.
3. Compares it with the committed `effective.txt`.
4. Writes a timestamped migration that inserts the added domains and deletes
   the removed ones, then rewrites `effective.txt`. When nothing changed it
   writes no migration.

The script never connects to a database. A person reviews and commits the
generated migration, and it reaches staging and production through the normal
deploy workflow, like any other migration.

The first run generates the migration that fills the table. It is ordered
after the generated schema migration that creates the table and functions.

A generated data migration is consistent with the repository's rule against
hand-writing schema migrations: it changes rows, not schema, it is produced by
tooling, and backfill migrations already set the precedent.

### Invisible captcha in the web app

#### Configuration

`VITE_TURNSTILE_SITE_KEY` is a new optional variable, documented in
`.env.example`.

Captcha is **active** when the variable is non-empty and the app is not
running in the desktop shell. Otherwise it is **inactive**: no script loads,
no token is sent, and the forms behave exactly as they do today.

This makes the rollout safe in any order up to the last step. The code can
ship before any key exists, and a site key can be set before Supabase starts
enforcing tokens, because Supabase ignores a token while captcha is off.

#### Captcha module

A small module under `src/lib/captcha/` hides Turnstile from the forms. It
exposes one hook, `useCaptcha()`, that returns:

| Member | Behaviour |
| --- | --- |
| `captchaWidget` | The element a form renders. Null when captcha is inactive. Invisible when active. |
| `runWithCaptchaToken(run)` | Runs one auth request with a token. Passes `undefined` when captcha is inactive. Rejects with a typed error, without running the request, when the widget reports an error or produces no token within 10 seconds. Afterwards it always discards the token and starts a fresh check, because a token is single-use. |

The widget starts its check when the form mounts, so a token is normally
ready before the visitor finishes typing. The library refreshes an expired
token on its own.

#### Auth client

`AuthClient.register`, `AuthClient.signIn`, and
`AuthClient.requestPasswordResetEmail` each accept an optional `captchaToken`
and pass it to supabase-js as `options.captchaToken`. The desktop branch of
`signIn` ignores it.

#### Forms

The registration form, the sign-in form, and the forgot-password form each:

1. Render `captchaWidget`.
2. On submit, send the auth request through `runWithCaptchaToken`, which
   supplies the token and resets the captcha after every attempt, successful
   or not.
3. Show a captcha failure as an alert above the fields, using `role="alert"`.
   The fields keep their values, and no field is marked invalid, because no
   field is at fault.

A rejected email address is the one failure that belongs to a field. The
registration form sets it as the error on the email field and moves keyboard
focus there, so a screen reader announces it.

The update-password form changes the password first. Supabase does not gate the
password change with the captcha, so a failed or blocked check never stops it.
The form then signs in with the new password through `runWithCaptchaToken`, so
that sign-in carries a captcha token whenever one is available. This sign-in is
best-effort. When it cannot run, for example because no token was produced, or
it fails, the failure is logged with `Logger.warn` and swallowed. The form still
reports success, because the session stays valid without the follow-up sign-in.
Only a failed password change is reported as an error.

No layout changes. The Invisible widget has no visible footprint.

### Messages

A helper beside the auth client classifies an auth error into a structured
kind, and the form components translate it with Lingui. The helper returns
data, never English text, as the internationalization rule requires.

| Kind | Recognised by | Shown on | Copy |
| --- | --- | --- | --- |
| Disposable email | The hook's marker string in the error message | The email field of the registration form, which takes keyboard focus | "Please use a permanent email address. Temporary email services are not supported." |
| Captcha failed | Error code `captcha_failed`, from Supabase Auth or from a rejected `runWithCaptchaToken` | A form-level alert above the fields of the registration, sign-in, and forgot-password forms. The update-password form never shows it, because the password change is not gated and a failed follow-up sign-in is only logged. | "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site." |

Every other auth error keeps its current behaviour.

The marker string is defined once in TypeScript and once in SQL. A database
test and a unit test each pin their own copy, and an end-to-end spec proves
the two agree.

## Data flow

Registration with captcha active:

1. The registration form mounts. The invisible widget obtains a token.
2. The visitor submits. The form awaits the token and calls
   `AuthClient.register` with it.
3. Supabase Auth verifies the token with Cloudflare. A bad or missing token
   ends here with `captcha_failed`.
4. Supabase Auth calls `public.auth_hook__before_user_created`. A disposable
   address ends here with the marker.
5. Supabase Auth creates the user and sends the confirmation email.
6. The form resets the captcha.

With captcha inactive, steps 1 and 3 do not happen and the token is
`undefined`. The hook runs either way.

## Error handling

| Situation | Result |
| --- | --- |
| Turnstile script blocked or slow | `runWithCaptchaToken` rejects after 10 seconds. The form shows the captcha message and stays usable for a retry. |
| Cloudflare judges the visitor a bot | Same as above. There is no interactive fallback in Invisible mode. |
| Token expired or already used | The form resets the captcha after every attempt, so the next submit uses a fresh token. |
| Hook raises or times out internally | The exception handler returns `{}` and the sign-up proceeds. |
| Disposable domain listed by mistake | Add it to `exempt.txt`, run the refresh script with `--no-download`, and ship the generated migration. |
| Captcha misconfigured in production | Turn off the captcha toggle in the Supabase dashboard. The app keeps sending tokens, which Supabase then ignores. |

## Testing

Implementation follows red/green TDD.

### Database tests (pgTAP)

- The lookup is true for a listed domain, a subdomain of a listed domain, and
  a mixed-case address. It is false for an unlisted domain, a null address,
  and a malformed address.
- The hook returns `{}` for an ordinary address and the exact error object for
  a disposable one.
- The hook returns `{}` for a malformed event, which exercises the fail-open
  handler.
- `anon`, `authenticated`, and `service_role` cannot execute the hook or the
  lookup. `supabase_auth_admin` can execute the hook.
- The table holds a known upstream domain after migrations run.

### Unit tests (Vitest)

- Error classification: the marker, `captcha_failed`, and an unrelated error.
- The two pure modules `useCaptcha` composes. The site-key resolver: inactive
  without a site key and inactive in the desktop shell. The token broker:
  token delivery, timeout, widget error, and reset. The hook itself is glue
  and is proven in a real browser by the token spec below.
- The auth client passes `captchaToken` through on all three calls and omits
  it when undefined.
- The refresh script's pure logic: parsing the upstream file, computing the
  effective list from the three inputs, computing the difference, and
  rendering the migration SQL.
- `effective.txt` equals upstream plus extra, minus exempt. This catches an
  override edit that was committed without regenerating.

### End-to-end tests (Playwright)

- **Stub.** A new setup helper answers requests for Cloudflare's Turnstile
  script with a small script that implements the widget API and succeeds at
  once with a dummy token. It is installed in the shared fixture next to the
  existing third-party stubs, in both places contexts are created.
- **Site key.** The Playwright web server starts Vite with
  `VITE_TURNSTILE_SITE_KEY` set to Cloudflare's always-pass invisible test
  key, so every spec that signs in or registers runs with captcha active.
- **Existing specs.** `account-registration.spec.ts` and `login.spec.ts` pass
  unchanged. They are run one at a time.
- **Token spec.** A new spec signs in through the form and asserts that the
  request to the Auth API carries the token the stub produced. It proves in
  the gate that the widget rendered, the form waited for it, and the auth
  client put it where Supabase Auth reads it.
- **New assertion.** A registration with a listed disposable domain shows the
  translated message, and no user exists for that address afterwards. The flow
  is driven through the form, and the database is read only as an oracle.
- **Live spec.** One new spec, tagged as third-party, removes the stub and
  runs against a stack with captcha enabled. It requires an environment
  variable that states the stack is captcha-enabled, so a default run skips it
  and a third-party run fails loudly without it. It asserts that an API
  sign-up with no token is rejected with `captcha_failed`, that a registration
  through the form with an ordinary address succeeds, and that a sign-in
  through the form succeeds. The no-token request is the one call made
  directly against the Auth API: the form always sends a token, and a direct
  call is exactly the behaviour under test.

### Acceptance criteria mapping

| Roadmap criterion | Proven by |
| --- | --- |
| A sign-up without a valid captcha token is rejected. | The live spec, run once for this milestone on this branch's own switched stack with captcha temporarily enabled, and again by the production verification step in the runbook. |
| A sign-up with a listed disposable domain is rejected even when the request skips the form. | The pgTAP hook tests, plus the new end-to-end assertion. The app has no client-side domain check, so a rejection seen through the form can only come from the server, which treats a direct API call the same way. |
| A sign-up with an ordinary address and a valid token succeeds. | `account-registration.spec.ts` with the stub, and the live spec with a real test token. |
| Existing end-to-end tests for registration and sign-in pass. | `account-registration.spec.ts` and `login.spec.ts`, run one at a time. |

## Runbook

`docs/signup-protection.md` is a new document with four parts:

1. **How it works.** A short version of the architecture above.
2. **Refreshing the domain list.** The refresh command, the override files,
   and how the migration reaches each environment.
3. **Verifying captcha locally.** How to enable captcha with Cloudflare's test
   keys on a switched local stack, run the live spec, and restore the config.
   The captcha block is never committed in its enabled state.
4. **Production and staging steps.** Exact values, click paths, a
   verification step, and rollback, for a person to perform. Agents do not
   perform them.

The production steps run in this order, and the order matters:

1. Merge and deploy. The migration creates the table, the functions, and the
   list. The hook is inert until it is enabled.
2. Enable the "before user created" hook in the Supabase dashboard, pointing
   at `public.auth_hook__before_user_created`.
3. Create a Turnstile widget in Cloudflare with the Invisible type and the web
   app's hostnames.
4. Add the site key to the web app's production environment and redeploy.
5. Confirm in the browser that the auth forms obtain a token.
6. Enable captcha in the Supabase dashboard with the Turnstile secret key.
7. Verify: a sign-up request with no token is rejected, and a sign-in through
   the app succeeds.

Step 6 must come last. Enabling captcha before the deployed app sends tokens
would lock every user out of sign-in.

Rollback is the reverse of steps 6 and 2: turn off captcha, and disable the
hook. Neither needs a deploy.

## Out of scope

- Removing existing accounts (M2), and the unverified-account lifecycle (M3).
- Captcha for the desktop app (D4). Once production captcha is on, the desktop
  shell cannot sign in to production until that follow-up lands. The shell is
  not published.
- Blocking a disposable address on an email change. The hook runs only when a
  user is created.
- Translating the auth errors that are shown untranslated today.
- Passing a captcha token from scripts that sign in with the anon key. They
  run against local stacks, where captcha is off.
- Behavioural or reputation scoring, password rules, and rate limits, as the
  roadmap states.

## Files touched

| Area | Files |
| --- | --- |
| Schema | New files under `supabase/schemas/` for the table, the lookup, and the hook. One generated schema migration and one generated data migration under `supabase/migrations/`. |
| Local stack | `supabase/config.toml` (hook enabled, captcha comment pointing at the runbook). |
| Database tests | New files under `supabase/tests/database/`. |
| Refresh tooling | `scripts/db/disposable-email-domains/` and a new script entry in `package.json`. |
| Web app | `src/lib/captcha/`, `src/clients/AuthClient/`, `src/views/RegisterView/`, `src/components/forms/SignInForm.tsx`, `src/components/forms/ResetPasswordForm.tsx`, `src/components/forms/AuthFormErrorAlert/` (the form-level captcha alert), `src/routes/signin.tsx`, `src/routes/forgot-password.tsx`, `src/lib/hooks/auth/`, and the Lingui catalogs. |
| Update password | `src/routes/update-password.tsx` and `src/lib/auth/updatePasswordAndSignIn/`. The password change runs first and is never gated by the captcha. The follow-up sign-in runs through `runWithCaptchaToken` and carries a captcha token when one is available. Any failure in that sign-in is logged with `Logger.warn` and does not fail the update. |
| Dependencies | `@marsidev/react-turnstile` in `package.json` and the lockfile. |
| Environment | `.env.example`. |
| End-to-end | `tests/e2e/setup/`, `tests/e2e/fixtures/e2e.fixture.ts`, `playwright.config.ts`, `tests/e2e/account-registration.spec.ts`, the new token spec, and the new live spec. |
| Documentation | `docs/signup-protection.md`, and the roadmap's M1 status and artifacts. |

This milestone changes `supabase/config.toml` and schema files, so the work
runs on this branch's own switched local Supabase stack. No reset, seed, or
migration command runs against the shared stack.
