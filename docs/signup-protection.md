# Signup protection

How the product rejects scripted and throwaway-address sign-ups, how to
maintain it, and the manual steps that turn it on in a hosted environment.

Design: [the signup protection spec](superpowers/specs/2026-12-07-signup-protection-design.md).

## How it works

Two controls run on every public sign-up. Neither asks the visitor to do
anything.

| Control | Where | What it rejects |
| --- | --- | --- |
| Disposable-domain block | `public.auth_hook__before_user_created`, a Postgres function Supabase Auth calls before it creates a user | An address whose domain, or a parent of it, is in `private.disposable_email_domains` |
| Invisible captcha | Cloudflare Turnstile in the browser, verified by Supabase Auth | A sign-up, sign-in, or password reset request without a valid browser token |

The hook fails open: if the check itself errors, the sign-up is allowed. It
runs whenever the Auth API creates a user for a sign-up, an invite, an OAuth
sign-in, or a magic link, including a request that never touches the form. It
does not run when an admin creates a user. A rejected sign-up gets this
response, and no user is created:

```text
HTTP 400
{"code":400,"error_code":"unknown","msg":"disposable_email_not_allowed"}
```

The registration form shows it on the email field as "Please use a permanent
email address. Temporary email services are not supported."

The web app runs the captcha only when `VITE_TURNSTILE_SITE_KEY` is set and it
is not running in the desktop shell. Without the key, no Cloudflare script
loads, no token is sent, and the forms behave as if captcha did not exist. With
the key, the app sends a token with registration, password sign-in, and
password reset. The update-password page also sends one with the sign-in it
makes after the password change. That sign-in is best-effort: the password
change itself never needs a token.

Once captcha is enabled in Supabase, a request with no token gets this
response. A rejected token gets the same status and error code with a
different message.

```text
HTTP 400
{"code":400,"error_code":"captcha_failed","msg":"captcha protection: request disallowed (no captcha_token found)"}
```

The forms show a captcha failure, whether Supabase rejected the token or the
browser never produced one, as "We could not verify your browser. Please try
again. If this keeps happening, turn off content blockers for this site."

Supabase cannot limit captcha to sign-up. Once it is enabled on a project,
password sign-in and password reset need a token too. Refreshing an existing
session does not, so people who are already signed in stay signed in.

The desktop app is not published, so no desktop user is affected. Its forms
load no captcha and send no token, so a desktop build pointed at an
environment with captcha enabled cannot sign in there with a password. Desktop
sign-up protection is a separate follow-up.

Deploys push migrations and edge functions, never `supabase/config.toml`. Every
hosted setting in this document is therefore changed by hand in a dashboard.
Never run `supabase config push` from this repository against a hosted
project: the committed config keeps captcha off.

## Refreshing the domain list

The list files live in `scripts/db/disposable-email-domains/`:

| File | Edit by hand? | Purpose |
| --- | --- | --- |
| `upstream-blocklist.txt` | No | The vendored open-source `disposable-email-domains` list (CC0), with its upstream commit in the header. |
| `extra-blocked.txt` | Yes | Domains to block that upstream does not list. |
| `exempt.txt` | Yes | Domains to allow even though upstream lists them. An exemption always wins. |
| `effective.txt` | No | What the migrations have produced so far: upstream plus extra, minus exempt. |

To pull the latest upstream list:

```bash
pnpm db:refresh-disposable-domains
```

To apply an edit to `extra-blocked.txt` or `exempt.txt` without downloading:

```bash
pnpm db:refresh-disposable-domains --no-download
```

Either command writes a migration under `supabase/migrations/`, named
`<timestamp>_sync_disposable_email_domains.sql`, that holds only the
difference, and it rewrites `effective.txt`. When nothing changed it writes no
migration. It never connects to a database.

The command stops and writes nothing when:

- The upstream list has fewer than 1000 domains, which means the download is
  broken. Run it again later.
- The change would remove more than 20 percent of the domains in
  `effective.txt`. Compare the upstream commit in `upstream-blocklist.txt` with
  the previous one. If the removal is intended, raise `MAXIMUM_REMOVED_PERCENT`
  in `DisposableEmailDomains/DisposableEmailDomains.ts` and run it again.
- `effective.txt` is missing while a sync migration already exists. Restore it
  and run the command again:

  ```bash
  git restore -- scripts/db/disposable-email-domains/effective.txt
  ```

After a refresh, review the generated migration, then commit it together with
the changed list files in one commit. It reaches staging and production through
the normal deploy, like any other migration. Applying it to a local stack means
running a reset, so do that only on a branch's own switched stack (see the
Supabase section of `CLAUDE.md`).

A real customer blocked by mistake is fixed the same way: add the domain to
`exempt.txt`, run the `--no-download` command, and ship the migration.

## Verifying captcha locally

The committed `supabase/config.toml` keeps captcha off, so nothing in local
development or in the end-to-end gate depends on Cloudflare. To prove real
enforcement, enable it temporarily on a branch's own switched stack. Never
commit the enabled block, and never do this on the shared stack.

1. Confirm the branch is on its own switched project. The first line must name
   the branch's project, not the develop local Supabase:

   ```bash
   ava supabase status
   ```

2. In `supabase/config.toml`, replace the commented `[auth.captcha]` block with
   the block below. The secret is Cloudflare's public "always passes" test
   secret, not a real key.

   ```toml
   [auth.captcha]
   enabled = true
   provider = "turnstile"
   secret = "1x0000000000000000000000000000000AA"
   ```

3. Restart the stack:

   ```bash
   ava supabase stop
   ava supabase start
   ```

4. Run the live spec. It loads the real Cloudflare script with Cloudflare's
   invisible test site key, so it needs network access.

   ```bash
   E2E_CAPTCHA_ENABLED_STACK=1 pnpm test:e2e:third-party signup-captcha-live.spec.ts
   ```

   Expected: three tests pass. They show that a sign-up with no token is
   rejected with `captcha_failed`, and that registration and sign-in through
   the forms succeed with a real token.

5. Restore the committed config and restart again:

   ```bash
   git checkout -- supabase/config.toml
   git status --short supabase/config.toml
   ava supabase stop
   ava supabase start
   pnpm test:e2e login.spec.ts
   ```

   Expected: `git status` prints nothing, and the login spec passes.

While captcha is enabled, everything that signs in with the anon key and no
token is rejected: seed scripts, helpers, and every other end-to-end spec. That
is expected, and it is why the block is never committed.

## Hosted environments: manual steps

A person performs these steps. Automated agents do not, because they change a
hosted project's settings.

Run the whole list for staging first, then for production. Do the steps in
order. The order is what keeps every user able to sign in: the app must be
sending tokens before Supabase starts requiring them.

### Before you start

- **Privacy policy.** Cloudflare's widget documentation
  (https://developers.cloudflare.com/turnstile/concepts/widget/) says: "As a
  condition of enabling invisible mode, you must reference Cloudflare's
  Turnstile Privacy Addendum in your own privacy policy." The addendum is at
  https://www.cloudflare.com/turnstile-privacy-policy/. The product's privacy
  policy is not in this repository: the auth pages link to
  https://www.avandarlabs.com/privacy-policy. Add the reference there before
  step 5 for production.
- **Preview deployments.** A Turnstile widget works only on the hostnames
  listed on it, and Cloudflare does not accept wildcards. If the web app's
  preview deployments use the staging Supabase project, sign-in on those
  previews stops working once captcha is enabled on staging in step 7. Decide
  how previews should behave before you do step 7 on staging.
- **Values for the commands below.** Set these in your terminal for the
  environment you are working on. The URL is the web app's
  `VITE_SUPABASE_API_URL` for that environment. The key is the project's anon
  (publishable) key, from the Supabase dashboard under Project Settings, API
  Keys.

  ```bash
  SUPABASE_URL="<the project's API URL>"
  SUPABASE_ANON_KEY="<the project's anon key>"
  ```

### Steps, in order

1. **Deploy the migrations.** Merge the change: to `develop` for staging, then
   to `main` for production. The deploy workflow applies these two
   migrations, which create the list table, the lookup, the hook function, and
   the domain list:

   - `supabase/migrations/20261208025756_add_disposable_email_signup_hook.sql`
   - `supabase/migrations/20261208025938_sync_disposable_email_domains.sql`

   The first one also grants `supabase_auth_admin` permission to run the hook
   function. Supabase Auth runs hooks as that role, so without the grant every
   sign-up would fail once the hook is enabled. Until step 3, the function is
   inert.

2. **Check the database.** This query only reads. Run it in the Supabase
   dashboard, the project, SQL Editor:

   ```sql
   select
     (select count(*) from supabase_migrations.schema_migrations
       where version in ('20261208025756', '20261208025938')
     ) as applied_migrations,
     has_function_privilege('supabase_auth_admin',
       'public.auth_hook__before_user_created(jsonb)', 'execute'
     ) as auth_can_run_hook,
     has_function_privilege('anon',
       'public.auth_hook__before_user_created(jsonb)', 'execute'
     ) as anon_can_run_hook,
     has_schema_privilege('supabase_auth_admin', 'public', 'usage')
       as auth_can_use_public,
     (select count(*) from private.disposable_email_domains) as listed_domains,
     public.auth_hook__before_user_created(
       '{"user": {"email": "probe@mailinator.com"}}'::jsonb
     ) as disposable_result,
     public.auth_hook__before_user_created(
       '{"user": {"email": "probe@example.com"}}'::jsonb
     ) as ordinary_result;
   ```

   Expected:

   | Column | Value |
   | --- | --- |
   | `applied_migrations` | `2` |
   | `auth_can_run_hook` | `true` |
   | `anon_can_run_hook` | `false` |
   | `auth_can_use_public` | `true` |
   | `listed_domains` | `10829`, or more after a later refresh. Never below 1000. |
   | `disposable_result` | `{"error": {"message": "disposable_email_not_allowed", "http_code": 400}}` |
   | `ordinary_result` | `{}` |

   If `auth_can_run_hook` or `auth_can_use_public` is `false`, stop. Do not
   enable the hook.

3. **Enable the sign-up hook.** Supabase dashboard, the project,
   Authentication, Auth Hooks (some dashboard versions call it Hooks), "Add
   hook", "Before User Created hook". Choose hook type Postgres, schema
   `public`, and function `auth_hook__before_user_created`. Make sure the hook
   is enabled, then save.

   Verify with a sign-up of a listed address. When the hook works, it creates
   nothing and sends no email:

   ```bash
   curl -sS -i -X POST "$SUPABASE_URL/auth/v1/signup" \
     -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
     -d '{"email":"probe@mailinator.com","password":"Probe-pass-1!"}'
   ```

   Expected: `HTTP/1.1 400` (or `HTTP/2 400`) and the body
   `{"code":400,"error_code":"unknown","msg":"disposable_email_not_allowed"}`.

   If it returns a user instead, the hook is not running, and Supabase sent a
   confirmation email to a public throwaway inbox. Delete that user under
   Authentication, Users, then recheck the hook settings.

4. **Create the Turnstile widget.** Cloudflare dashboard, Turnstile, "Add
   widget":

   - **Widget name:** the environment, for example `Production`.
   - **Hostname management:** the web app's hostname for that environment
     only. For production that is `app.avandarlabs.com`. A listed hostname
     also covers its subdomains.
   - **Widget mode:** **Invisible**. It must be Invisible. The app hides the
     widget's container and offers no way to click it. A Managed widget can
     ask for a click, and would then hang with nothing to click, so the
     visitor would see the captcha message after 10 seconds. A Non-Interactive
     widget never asks for a click, but it is a visible widget, and the app
     would hide it. Cloudflare also makes Invisible mode the one that needs
     the privacy policy reference described above.
   - **Region:** Rest of World. It cannot be changed later.
   - **Pre-clearance:** leave it off.

   Select "Create", then copy the Site Key and the Secret Key. The Site Key is
   public and goes into the web app in step 5. The Secret Key is a secret and
   goes only into Supabase in step 7.

5. **Give the web app the site key.** In the web app's Vercel project:
   Settings, Environment Variables, "Add New". Set the key to
   `VITE_TURNSTILE_SITE_KEY` and the value to the Site Key from step 4. Tick
   only the environment you are working on: Production for production, or the
   environment that builds the staging site for staging. Save. Then open
   Deployments, choose the latest deployment of that environment, open its
   "..." menu, and choose "Redeploy". The redeploy is needed because Vite
   writes `VITE_` variables into the build.

   From this deploy on, the forms depend on Cloudflare's script even though
   Supabase is not checking tokens yet. A browser that cannot run the script
   sees the captcha message. Do step 6 right away.

6. **Confirm the app sends a token.** Open the deployed sign-in page with the
   browser's developer tools on the Network tab, and sign in. The request to
   `/auth/v1/token?grant_type=password` must carry a
   `gotrue_meta_security.captcha_token` value in its request body, and the
   console must show no warning starting "Cloudflare Turnstile".

   If sign-in shows the captcha message instead, the widget is misconfigured.
   Check the widget mode and the hostname in step 4. If it cannot be fixed
   quickly, remove the variable and redeploy, as described under "Rollback".
   Do not continue until a token is sent.

7. **Enable captcha in Supabase.** Supabase dashboard, the project,
   Authentication, Attack Protection (some dashboard versions, and Supabase's
   captcha guide, show it as Project Settings, Authentication, Bot and Abuse
   Protection). Turn on "Enable Captcha protection", choose Turnstile by
   Cloudflare as the provider, paste the Secret Key from step 4, and save.

   This step must come last. Enabling it before step 6 succeeds locks every
   user out of sign-in.

8. **Verify.** Sign in through the deployed app: it must succeed. Then send a
   sign-up with no token, using Resend's test address:

   ```bash
   curl -sS -i -X POST "$SUPABASE_URL/auth/v1/signup" \
     -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
     -d '{"email":"delivered@resend.dev","password":"Probe-pass-1!"}'
   ```

   Expected: status 400 and the body
   `{"code":400,"error_code":"captcha_failed","msg":"captcha protection: request disallowed (no captcha_token found)"}`.
   No user is created. If it returns a user instead, captcha is not enforcing:
   delete that user under Authentication, Users, and recheck step 7.

### Rollback

Pick the rollback that matches the symptom.

- **Supabase rejects tokens the app sends** (for example, a wrong Secret Key).
  Turn off "Enable Captcha protection" in the same place as step 7, and save.
  No deploy is needed. The app keeps sending tokens, and Supabase ignores
  them.
- **The browser cannot produce a token** (the captcha message appears even
  with "Enable Captcha protection" off). First make sure Supabase captcha is
  off, as above. Then delete `VITE_TURNSTILE_SITE_KEY` from that environment
  in the Vercel project's Settings, Environment Variables, and redeploy as in
  step 5. Never remove the key while Supabase captcha is on: every sign-in
  would fail.
- **The domain block misbehaves.** Disable the Before User Created hook under
  Authentication, Auth Hooks, and save. No deploy is needed. Leave the
  migrations and the function in place.
- **One real domain is blocked by mistake.** Leave the hook on, and follow the
  exemption steps under "Refreshing the domain list".
