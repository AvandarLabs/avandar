# Rejecting disposable-address and scripted sign-ups

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>93</td><td>Insertions (+)</td><td>38,092</td></tr>
> <tr><td>Added</td><td>51</td><td>Deletions (-)</td><td>169</td></tr>
> <tr><td>Deleted</td><td>0</td><td>Net change</td><td>+37,923</td></tr>
> </table>

</small>

## 1. Purpose

Anyone could create an account with an address from a disposable-inbox service such as `mailinator.com`, or script sign-ups by posting straight to the Supabase Auth API, and nothing in the sign-up path told either apart from a real visitor. Each such sign-up wrote a user row and sent a confirmation email to an inbox nobody keeps. After this change a sign-up on a known disposable domain is refused before any user row exists, whether it came through the form or not, and the registration, sign-in, and forgot-password forms can carry an invisible browser check<sup>G4</sup> that Supabase verifies. A real visitor sees nothing new unless they are refused. Neither protection is active in a hosted project<sup>G18</sup> until a person performs the manual steps this change documents.

This change:

- Refuses sign-ups on about 10,800 known disposable-inbox domains inside Supabase Auth, before a user exists, even when the request skips the form (§4).
- Fixes `pnpm db:new-migration` so the migrations it generates include the grant Supabase Auth needs to call the domain check<sup>G14</sup> (§5).
- Adds a command that updates the domain list from the open-source list it is copied from, writing only the added and removed domains as a new migration (§6).
- Adds an invisible Cloudflare Turnstile<sup>G41</sup> browser check<sup>G4</sup> to the web app, off unless a site key<sup>G33</sup> is configured (§7).
- Sends the browser check's<sup>G4</sup> token<sup>G39</sup> with registration, sign-in, and password reset, and shows a translated message for each kind of refusal (§8).
- Runs the end-to-end tests against a local stand-in<sup>G35</sup> for Cloudflare's script, plus a second Playwright project<sup>G26</sup> whose build has the browser check<sup>G4</sup> on (§9).
- Documents the ordered manual steps that turn both protections on in a hosted project<sup>G18</sup> (§10).

## 2. Background technical context

```text
supabase/
└── schemas/                    (changed)
scripts/db/
├── new-migration/
└── reconcile-privileges/       (changed)
src/
├── clients/AuthClient/         (changed)
├── lib/captcha/                (new)
├── routes/                     (changed)
└── views/RegisterView/         (changed)
tests/e2e/fixtures/
└── e2e.fixture.ts              (changed)
playwright.config.ts            (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `supabase/schemas/` | The declarative schema: SQL files that state what the database should contain. `pnpm db:new-migration` turns a change here into a migration in `supabase/migrations/`, which is what a database is built from. |
| `new-migration/` | The script behind `pnpm db:new-migration`. It runs `supabase db diff` to write the migration, then the privilege reconciler<sup>G28</sup> to add the grants the diff cannot see. |
| `reconcile-privileges/` | The privilege reconciler<sup>G28</sup>, which appends to a new migration the grants and revokes `supabase db diff` misses. `pnpm test:db` also runs it as a gate: a check that fails when the privileges the migrations produce differ from what `supabase/schemas/` declares. |
| `AuthClient` | The web app's wrapper around Supabase Auth, which the auth forms call to register, sign in, and request a password reset. Inside the desktop app<sup>G13</sup>, its sign-in goes through that app's own auth provider instead of supabase-js. |
| `src/lib/captcha/` | The invisible Cloudflare Turnstile<sup>G41</sup> check this change adds. Its `useCaptcha` React hook renders the hidden widget<sup>G42</sup> inside a form and returns `runWithCaptchaToken`, which wraps the form's `AuthClient` call. |
| `src/routes/` | One file per page, named after its URL. `signin.tsx`, `forgot-password.tsx`, and `update-password.tsx` each define their page and the request it sends through `AuthClient`. |
| `RegisterView` | The `/register` page, which `src/routes/register.tsx` renders. Its React hooks build the registration form and send the sign-up through `AuthClient.register`. |
| `e2e.fixture.ts` | Defines the `test` most end-to-end specs import. Its `context` fixture sets up every browser context<sup>G5</sup> a spec's `page` opens in, such as by answering third-party scripts with local stubs. |
| `playwright.config.ts` | Configures an end-to-end run and starts the Vite and edge function servers it needs. A preflight<sup>G27</sup> in it first checks that the Vite ports are free and the local Supabase API answers. |

</small>

## 3. Shape of the solution

This section gives the moving parts of the whole change and how a sign-up request travels through them. There are two protections, and they are independent: either one can be turned on in a hosted project<sup>G18</sup> without the other, and they meet only where the web app turns a refusal into a message.

The first protection is server-side. Supabase Auth calls a Postgres function, `public.auth_hook__before_user_created`, every time it is about to create a user for a sign-up, an invite, an OAuth sign-in, or a magic link (§4.2 lists the exceptions), and the function refuses the request when the address's domain, or a parent of it, is in `private.disposable_email_domains`. Because Supabase Auth makes the call, a script that posts to the Auth API directly is refused the same way as the form.

The second protection starts in the browser. When the web app is built with a Cloudflare Turnstile<sup>G41</sup> site key<sup>G33</sup>, the registration, sign-in, and forgot-password forms, and the update-password page for the sign-in it makes after saving a new password (§8.3), render a hidden Turnstile widget<sup>G42</sup>, take one token<sup>G39</sup> from it per submit, and send the token in the auth request. Supabase Auth checks that token with Cloudflare only once captcha<sup>G7</sup> is turned on in the project's Supabase dashboard. Without a site key the forms load nothing from Cloudflare and send no token.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 270}}}%%
flowchart TD
  F["Registration, sign-in,<br/>or password reset form<br/>calls runWithCaptchaToken on submit"]
  W["Hidden Turnstile widget<br/>produces tokens"]
  B["Token broker<br/>hands one token to one request"]
  C["AuthClient<br/>puts the token in the request body"]
  A["Supabase Auth<br/>checks the token with Cloudflare<br/>when captcha is on<br/>in the Supabase dashboard"]
  H["public.auth_hook__before_user_created<br/>runs before a user is created"]
  L["private.util__is_disposable_email<br/>looks the domain up"]
  T[("private.disposable_email_domains<br/>about 10,800 domains")]
  W -- "token" --> B
  F -- "asks for a token" --> B
  F -- "email, password, token" --> C
  C -- "HTTP request" --> A
  A -- "sign-ups only" --> H
  H --> L
  L -- "reads" --> T
```

> *Only sign-ups reach the hook<sup>G3</sup>, while every form's request carries a token<sup>G39</sup> whenever the build has a site key<sup>G33</sup>. A script that calls Supabase Auth directly skips the form but not the hook.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **token<sup>G39</sup>** | The one-time string the widget<sup>G42</sup> produces when its check passes, which the broker<sup>G40</sup> holds until a form asks for it. |
> | **reads** | The lookup<sup>G22</sup> function queries the domain table for the address's domain and each parent domain. |

The rest of the change keeps those two protections maintainable. The domain list lives in files under `scripts/db/disposable-email-domains/`, and a refresh command<sup>G29</sup> turns a change in those files into a migration (§6). The function that Supabase Auth calls needs an EXECUTE grant to the role Auth connects as, and the repository's migration generator previously dropped that grant (§5). The end-to-end tests answer Cloudflare's script with a local stand-in<sup>G35</sup> so that no test depends on Cloudflare (§9). The order in which a person turns the protections on in a hosted project<sup>G18</sup> is what keeps every user able to sign in (§10).

## 4. Supabase Auth refuses a sign-up on a listed disposable domain before it creates the user

This strand is the server-side protection: a table of domains, a lookup<sup>G22</sup> function, and the function Supabase Auth calls. It answers what is refused, what happens when the domain check<sup>G14</sup> itself breaks, and who is allowed to call what.

### 4.1 A listed domain also blocks every subdomain under it, but the last label of a longer domain, such as `com`, is never looked up on its own

The list is one column of lower-case domains in a table that the Data API<sup>G10</sup> does not serve and that grants nothing to anybody. The lookup<sup>G22</sup> splits the address's domain into labels<sup>G20</sup> and checks the full domain and each parent, stopping before the last label.

**File: `supabase/schemas/01.disposable_email_domains.sql`**

```sql {3,10-12}
create or replace function private.util__is_disposable_email (p_email text) returns boolean as $$
  with domain_labels as (
    select string_to_array(rtrim(public.util__email_domain(p_email), '.'), '.') as labels
  ),
  candidate_domains as (
    select array_to_string(labels[label_index:], '.') as domain
    from
      domain_labels,
      generate_subscripts(labels, 1) as label_index
    where
      label_index = 1 or
      label_index < array_length(labels, 1)
  )
  select exists (
    select 1
    from
      candidate_domains
      join private.disposable_email_domains using (domain)
  );
$$ language sql stable
```

`public.util__email_domain` already existed. It trims and lower-cases the address and returns the part after `@`, or null when the address is not one `@` with text on both sides. The `where` clause keeps the first suffix, which is the whole domain, and every suffix that still has at least two labels<sup>G20</sup>.

| Address | Domains checked | Result with `throwaway.test` listed |
| --- | --- | --- |
| `someone@mx.inbox.throwaway.test` | `mx.inbox.throwaway.test`, `inbox.throwaway.test`, `throwaway.test` | refused |
| `Someone@ThrowAway.TEST` | `throwaway.test` | refused, because the helper lower-cases first |
| `someone@throwaway.test.` | `throwaway.test` | refused, because `rtrim` drops the trailing dot of a fully qualified name |
| `someone@host.guardtld` with `guardtld` listed | `host.guardtld` | allowed, because the bare label<sup>G20</sup> `guardtld` is never a candidate<sup>G6</sup> |
| `null`, or `not-an-email` | none | allowed, because `string_to_array(null, '.')` has no subscripts |

The lookup<sup>G22</sup> returns false for a null address rather than raising, because `auth.users.email` is nullable for phone accounts; raising would send each such sign-up through the hook<sup>G3</sup>'s error handler (§4.2) and log a failed-open<sup>G17</sup> warning every time. A single-label<sup>G20</sup> domain such as `someone@localhost` is checked as `localhost`, because the first suffix is always kept.

Matching is an exact comparison against lower-case text, so a stored domain in any other case could never match. A check constraint, `disposable_email_domains__domain_is_lower_case`, makes that state impossible rather than leaving it to whoever writes the rows, and the refresh command<sup>G29</sup> lower-cases every line it reads (§6). The primary key on `domain` is the index each candidate<sup>G6</sup> is joined against, so the lookup<sup>G22</sup> is at most a few index probes.

### 4.2 The sign-up hook refuses with the fixed text `disposable_email_not_allowed`, and lets the sign-up through whenever its own domain lookup fails

Supabase Auth sends the pending user as JSON and creates the user only when the function returns an empty object [1]. Any other answer must be an `error` object, which Auth turns into the HTTP response.

**File: `supabase/schemas/50.auth_hook__before_user_created.sql`**

```sql {3-10,17-22}
create or replace function public.auth_hook__before_user_created (event jsonb) returns jsonb as $$
begin
  if private.util__is_disposable_email(event -> 'user' ->> 'email') then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 400,
        'message', 'disposable_email_not_allowed'
      )
    );
  end if;

  return '{}'::jsonb;
exception
  -- `when others` does not catch a cancelled statement, such as a statement
  -- timeout, so that case has its own handler.
  when query_canceled then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
  when others then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
end;
$$ language plpgsql security definer
```

The message is a marker<sup>G23</sup>, not a sentence. Supabase Auth returns it verbatim, as `{"code":400,"error_code":"unknown","msg":"disposable_email_not_allowed"}`, so the web app recognises it and shows its own translated sentence (§8.1), and a script calling the API needs no explanation. The same literal is written in `src/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError.ts`, and the two must stay identical; the end-to-end registration test asserts the translated sentence, so it fails if they drift.

The function fails open<sup>G17</sup>: any error in the lookup<sup>G22</sup> is logged as a warning and the sign-up proceeds. That needs two handlers, because PL/pgSQL's `others` matches every error except `query_canceled` and `assert_failure` [2], and a statement timeout arrives as `query_canceled`. Without the first handler, a slow lookup would refuse real sign-ups. Both paths are exercised by `supabase/tests/database/signup_protection/disposable_email_hook.test.sql`: it renames the table so the lookup raises, then replaces it with a view that sleeps past a 200 ms statement timeout. A run of `pnpm test:db` prints both warnings on its way to passing:

```text
WARNING:  auth_hook__before_user_created failed open: relation "private.disposable_email_domains" does not exist
WARNING:  auth_hook__before_user_created failed open: canceling statement due to statement timeout
```

What the hook<sup>G3</sup> covers is set by Supabase Auth, not by this code. `docs/signup-protection.md` records that Auth runs it whenever it creates a user for a sign-up, an invite, an OAuth sign-in, or a magic link, and not when an admin creates a user. The design spec, `docs/superpowers/specs/2026-12-07-signup-protection-design.md`, adds that Auth skips it when the address already has an account.

### 4.3 Only the role Supabase Auth connects as can call the sign-up hook, and no Data API role can read the domain list

`security definer` makes the hook<sup>G3</sup> run as its owner, so it reads the `private` table without that schema or table granting anything to the Auth server's role. The privileges each role ends up with are these. The hook's pgTAP<sup>G25</sup> file asserts every cell except `supabase_auth_admin`'s two "no grant" cells, which follow from the schema files granting that role nothing on the table or the lookup<sup>G22</sup>:

| Role | `private.disposable_email_domains` | `private.util__is_disposable_email` | `public.auth_hook__before_user_created` |
| --- | --- | --- | --- |
| `anon`, `authenticated`, `service_role` | no SELECT | no EXECUTE | no EXECUTE |
| `supabase_auth_admin` | no grant, reached only through the hook<sup>G3</sup> | no grant, reached only through the hook<sup>G3</sup> | EXECUTE, plus the USAGE on `public` it already had |

The hook<sup>G3</sup> lives in `public` rather than `private` because the role that calls it needs USAGE on the function's schema, and `private` grants USAGE only to `authenticated` (`supabase/schemas/00.private.sql`). Sitting in `public` puts the hook on the Data API<sup>G10</sup> as a callable function, so the hook's own revoke from `public`, `anon`, `authenticated`, and `service_role` is what stops a caller from probing the list one address at a time through the Data API. The lookup<sup>G22</sup> sits in `private`, which the Data API does not serve at all. Its revoke covers SQL that runs as `authenticated`, the one role with USAGE on `private`.

### 4.4 The local stack runs the sign-up hook from `config.toml`, but a hosted Supabase project needs it switched on in the Supabase dashboard

`supabase/config.toml` gains an `[auth.hook.before_user_created]` block that points at `pg-functions://postgres/public/auth_hook__before_user_created`, so every local stack<sup>G21</sup> built from this revision refuses disposable sign-ups. The commented `[auth.captcha]` block stays commented, which keeps captcha<sup>G7</sup> off for local development, seeding<sup>G32</sup>, and the end-to-end tests. The repository's deploy workflows apply migrations and edge functions and never push `config.toml`, so in staging and production the hook<sup>G3</sup> function arrives inert and stays that way until a person enables it (§10). Local seed users and end-to-end users are unaffected: the seed addresses are not on the list, and the end-to-end setup creates its users through the admin API<sup>G1</sup>, which does not call the hook.

The schema change is one migration, `supabase/migrations/20261208025756_add_disposable_email_signup_hook.sql`, generated by `pnpm db:new-migration`. The list itself arrives in a second, separately generated migration (§6).

## 5. Migrations generated by `pnpm db:new-migration` now include the grant that lets Supabase Auth call the sign-up hook

This strand is a fix to the repository's migration tooling that §4's hook depends on. It is independent of the web app.

### 5.1 `pnpm db:new-migration` left the hook's EXECUTE grant to `supabase_auth_admin` out of the migration

#### The Problem

`pnpm db:new-migration` runs `supabase db diff` and then a privilege reconciler<sup>G28</sup>, `scripts/db/reconcile-privileges/`, that appends the grants and revokes the diff cannot see. The reconciler works inside a transaction it always rolls back. It first strips<sup>G36</sup> the Data API roles<sup>G11</sup>' privileges on tables, columns, and schemas back to what a newly created object has, then replays<sup>G30</sup> every privilege statement in `supabase/schemas/` and reads the resulting ACLs. It compares those with the ACLs the database actually has, and for each object where the two differ it emits `revoke all ... from public, anon, authenticated, service_role` followed by the declared grants. It read and wrote only those four roles. The hook<sup>G3</sup>'s schema file declares `grant execute ... to supabase_auth_admin`, so the generated migration left that grant out, and Supabase Auth could not have called the function: once the hook is enabled, every sign-up would fail.

#### The Solution

The reconciler<sup>G28</sup> now manages `supabase_auth_admin`, but only on a function whose schema file names that role in a `grant` or `revoke`. Everywhere else the reconciler ignores the role, so a generated migration never revokes a privilege that Supabase itself gives that role and that `supabase/schemas/` says nothing about. Managing the role on every object was the alternative; the comment on `AUTH_ADMIN_GRANTEE` names what the narrow scope avoids, a generated migration revoking a Supabase-internal privilege.

The role enters at four points of the existing pipeline:

| Point | Before | Now |
| --- | --- | --- |
| Reading declarations<sup>G12</sup>, `getDeclarationsFromSchemaFiles` | records revoked function signatures | also records `authAdminFunctionSignatures`: functions whose `grant` or `revoke` names the role, quoted or not |
| Reading ACLs, `PrivilegeSql` snapshot<sup>G34</sup> | rows for the four Data API roles<sup>G11</sup> | also rows for `supabase_auth_admin` on those functions only |
| Stripping before the replay<sup>G30</sup>, `PrivilegeSql` strip<sup>G36</sup> | relation, column, and schema privileges only | also revokes `supabase_auth_admin` from those functions |
| Emitting SQL, `getStatementsForObject` | `revoke all ... from public, anon, authenticated, service_role` | adds `, supabase_auth_admin` to that revoke when the database's current privileges or the replayed<sup>G30</sup> ones give the role a privilege on the function |

The snapshot<sup>G34</sup> row is what puts the missing grant in the migration. Once the replayed<sup>G30</sup> privileges include the role's EXECUTE and the database's do not, the existing comparison marks the function as changed, and the existing grant builder writes one `grant` per declared grantee, the new role included. The strip<sup>G36</sup> and the extra revoke grantee are for the opposite case, a grant the schema files no longer declare.

Before this change the strip<sup>G36</sup> left every function alone, because each function's declaration<sup>G12</sup> revokes from all four Data API roles<sup>G11</sup> before granting, so replaying<sup>G30</sup> it lands on the declared privileges whatever the function held before. The hook<sup>G3</sup>'s declaration grants to `supabase_auth_admin` without first revoking from it, so replaying it can add that role's EXECUTE but never remove it. Without the strip, anything the role already held on the function, such as a grant option added by hand, would survive the replay, the replayed privileges would match the database's, and the extra privilege would never be revoked.

The declared signatures are matched to functions by resolving each with `to_regprocedure` to an object ID, because Postgres prints a function's arguments as `event jsonb` while the schema file writes `(jsonb)`. A signature Postgres cannot resolve is ignored.

The result for the hook<sup>G3</sup> is the last three lines of the generated migration:

**File: `supabase/migrations/20261208025756_add_disposable_email_signup_hook.sql`**

```sql {2,3}
revoke all privileges on function private.util__is_disposable_email(p_email text) from public, anon, authenticated, service_role;
revoke all privileges on function public.auth_hook__before_user_created(event jsonb) from public, anon, authenticated, service_role, supabase_auth_admin;
grant EXECUTE on function public.auth_hook__before_user_created(event jsonb) to "supabase_auth_admin";
```

The lookup's<sup>G22</sup> revoke does not name the role, because its schema file does not.

**For every object other than a function whose schema file names `supabase_auth_admin`, the reconciler<sup>G28</sup> emits the same SQL as before.** For an object that is not such a function, the extra grantee list is empty, and `[ALL_GRANTEES, ...[]].join(", ")` is `ALL_GRANTEES`, so the revoke text is the same string as before. When no schema file names the role, the list of signatures is empty, `_toValuesList([])` renders `select null::text where false`, and both the snapshot's<sup>G34</sup> extra rows and the strip<sup>G36</sup> loop run over zero functions. At this revision the reconciler's gate in `pnpm test:db` reports 517 declared privileges, 517 in the database, and no surplus or missing entries.

## 6. A refresh command turns changes to the domain list files into a migration that adds or removes only the domains that changed

This strand is how the table from §4 gets its rows and keeps them current. It is a command a developer runs, `pnpm db:refresh-disposable-domains`, and nothing in the app calls it.

**The command never connects to a database.** A reader who expects it to diff the live table will misread every guard below. The difference it writes is computed against `effective.txt`, a committed file that records what the migrations have produced so far, so `effective.txt` and the migration must always be committed together.

| File in `scripts/db/disposable-email-domains/` | Edited by hand | Holds |
| --- | --- | --- |
| `upstream-blocklist.txt` | no | the open-source `disposable-email-domains` list [3], with the upstream<sup>G43</sup> commit it came from in its header |
| `extra-blocked.txt` | yes | domains to refuse that upstream<sup>G43</sup> does not list; empty at this revision |
| `exempt.txt` | yes | domains to allow even though the upstream list<sup>G43</sup> includes them; an exemption always wins; empty at this revision |
| `effective.txt` | no | upstream<sup>G43</sup> plus extra, minus exempt, as of the last refresh |

The two override files<sup>G24</sup>, `extra-blocked.txt` and `exempt.txt`, exist so a refresh cannot undo a manual correction: without `exempt.txt`, a real customer's domain listed by mistake upstream<sup>G43</sup> would be unblocked only until the next download.

### 6.1 The command runs four steps, and only the last one writes files

```mermaid
flowchart TD
  S1["Step 1. _findEarlyBlock<br/>checks the local list files<br/>before any network call"]
  S2["Step 2. UpstreamDownload.downloadFileContents<br/>fetches the list at its newest commit<br/>(skipped with --no-download)"]
  S3["Step 3. DisposableEmailDomains.makeRefreshOutcomeFromListContents<br/>merges the lists, computes the difference,<br/>applies the guards, renders SQL"]
  S4["Step 4. PlannedWrites<br/>stages every file as .tmp, then renames<br/>upstream list, migration, effective.txt in order"]
  X["Stop: prints the problem and the fix,<br/>exits 1, writes nothing"]
  S1 -- "lists are usable" --> S2
  S2 --> S3
  S3 -- "outcome is ready" --> S4
  S1 -- "a list is missing or has a bad line" --> X
  S2 -- "GitHub fails or the list has a bad line" --> X
  S3 -- "a guard refuses the change" --> X
```

> *Every stop before step 4 leaves the files exactly as they were. Step 4 is the only step that writes.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **guard** | One of the two checks in §6.2 that refuse a short upstream list<sup>G43</sup> or a large removal of domains. |
> | **upstream list<sup>G43</sup>** | The open-source list of disposable domains that the command downloads from GitHub. |
> | **effective.txt** | The committed record of the domains the migrations have put in the table so far. |

#### Step 1. `_findEarlyBlock`

Reads `extra-blocked.txt`, `exempt.txt`, `effective.txt`, and, with `--no-download`, `upstream-blocklist.txt`, and returns the first problem: a missing file, or a line that is not a plain domain. `effective.txt` may be missing only while no `*_sync_disposable_email_domains.sql` migration exists; after that its absence would hide which domains to remove, so it is a stop. Running this before the download means a typo in `exempt.txt` is reported in a second rather than after a network round trip.

#### Step 2. `UpstreamDownload.downloadFileContents`

Asks the GitHub API for the newest commit that changed the upstream list<sup>G43</sup> file, then downloads the file at that commit's SHA, so the content and the commit recorded in the header always match. Each request has a 30 second timeout, and a still-working line prints every 10 seconds. A network failure, an HTTP error, or a commit list in an unexpected shape becomes a stop with its own fix line. The downloaded text is parsed in this step, so an invalid line stops the command before anything is planned. `--no-download` skips this step and uses the committed `upstream-blocklist.txt`, which is how an edit to `extra-blocked.txt` or `exempt.txt` is applied.

#### Step 3. `DisposableEmailDomains.makeRefreshOutcomeFromListContents`

A pure function: it reads text and returns either a plan or the reason to stop. It parses the four lists into sorted, unique, lower-case domains, computes the effective list<sup>G15</sup>, compares it with the previous `effective.txt` to get the added and removed domains, applies the two guards in §6.2, and renders the migration. Inserts go in chunks of 1,000 rows with `on conflict (domain) do nothing`, and removals go in one `delete ... where domain in (...)`. An empty difference renders no migration at all.

#### Step 4. `PlannedWrites`

`getChangedWrites` drops every planned file whose current content already matches, and `applyInOrder` writes the rest. §6.4 explains the order.

### 6.2 A truncated or broken download cannot remove most of the blocked domains, because the command refuses a short list or a large removal

Two guards in step 3 refuse a change that looks like a broken source rather than a real update:

- An upstream list<sup>G43</sup> with fewer than 1,000 domains is refused. The published list has about 10,800, so a much shorter file points to a failed or truncated download.
- A change that would remove more than 20 percent of the previous effective list<sup>G15</sup> is refused. The comparison multiplies instead of dividing, `removedCount * 100 > previousCount * 20`, so it is exact: with the current 10,829 domains, removing 2,165 is allowed and removing 2,166 stops the command.

Both thresholds are constants, `MINIMUM_UPSTREAM_DOMAIN_COUNT` and `MAXIMUM_REMOVED_PERCENT` in `DisposableEmailDomains.ts`, and the stop message tells the developer to raise the second one deliberately when a large removal is intended.

### 6.3 Text from the upstream list cannot reach the generated SQL unchecked

The upstream<sup>G43</sup> file is third-party input that ends up inside a migration. Every line must match `^[a-z0-9._-]+$` when it is parsed, and every domain is checked against the same pattern again when the SQL is rendered, then quoted with `quoteSqlLiteral`. A refused line is echoed in the error message only after control characters are removed and the text is cut to 200 characters, so a hostile line cannot write terminal escape codes or flood the output.

### 6.4 The command stages every file as a temporary copy first, so a failed write never leaves a file cut short

Each changed file is first written beside its target as `<target>.tmp`, and only once every one of them is written are they renamed into place, in the order upstream list<sup>G43</sup>, migration, `effective.txt`. A failure while staging removes the staged files and reports that nothing was written. A failure during the renames removes the staged files it has not moved and names what already changed. The migration is renamed before `effective.txt` because `effective.txt` is the record the next run diffs against: if the migration's rename succeeds and `effective.txt`'s fails, the stop message tells the developer to delete the new migration before running again, since the next run would otherwise compute the same difference and write it a second time. `.gitignore` ignores the `.tmp` files a crash can leave behind.

### 6.5 The first refresh inserted every domain, and a refresh with no change writes nothing

On the first run no sync migration<sup>G37</sup> existed, so the missing `effective.txt` was allowed and treated as empty. Upstream<sup>G43</sup> had 10,829 domains after parsing, both override files<sup>G24</sup> were empty, so the difference was 10,829 additions and no removals: `supabase/migrations/20261208025938_sync_disposable_email_domains.sql`, with 11 insert statements and no delete. Running `pnpm db:refresh-disposable-domains --no-download` at this revision prints `The list is unchanged. No migration written.` and changes no file, because every planned write already matches. `DisposableEmailDomains.committedFiles.test.ts` asserts that the committed `effective.txt` equals upstream plus extra minus exempt, which catches an override file edited without running the command.

## 7. The web app gets an invisible Cloudflare Turnstile browser check that adds a fresh token to each auth request

This strand is the browser half of the second protection. It covers when the browser check<sup>G4</sup> is on, how a token<sup>G39</sup> gets from Cloudflare's widget<sup>G42</sup> to a request, and how the forms fail fast when the browser check cannot run. §8 wires it into the forms.

### 7.1 The browser check runs only when the web app is built with a Turnstile site key and is not running as the desktop app

`getCaptchaSiteKeyFromEnvironment` returns the trimmed `VITE_TURNSTILE_SITE_KEY`, or undefined when the key is empty or the app runs as the desktop app<sup>G13</sup>. Undefined means no widget<sup>G42</sup> renders, no script loads from Cloudflare, and every request runs with an undefined token<sup>G39</sup>, which is the local and end-to-end default. Vite writes `VITE_` variables into the build, so changing the key in a hosted environment takes a redeploy.

### 7.2 The forms hide the Turnstile widget, so its mode in the Cloudflare dashboard must be Invisible

`CaptchaWidget` renders `@marsidev/react-turnstile`'s `Turnstile` component, the binding Supabase's captcha<sup>G7</sup> guide uses [4], with `size: "invisible"`, `tabIndex: -1`, and `aria-hidden`. In version 1.6.4 the `invisible` size gives the container zero width and height with overflow hidden, so it only hides the container: it does not change what Cloudflare does. If the widget<sup>G42</sup> was created in the Cloudflare dashboard in Managed mode and Cloudflare decides the visitor must tick a box [5], there is nothing to click, no token<sup>G39</sup> arrives, and the visitor sees the captcha message<sup>G8</sup> after 10 seconds. `.env.example` and `docs/signup-protection.md` both require Invisible mode<sup>G19</sup> for this reason. There is nothing to show in a screenshot: the widget renders an empty, zero-size element inside each form.

### 7.3 Each Turnstile token goes to exactly one auth request

The widget<sup>G42</sup> produces tokens<sup>G39</sup> whenever Cloudflare finishes a check, which is usually long before the user submits. A form needs one token at the moment it submits, and a Turnstile<sup>G41</sup> token can be verified only once [6], so a token handed to two requests would fail the second. `createCaptchaTokenBroker` sits between the two and holds at most one token.

```mermaid
%%{init: {'state': {'nodeSpacing': 160, 'rankSpacing': 70}}}%%
stateDiagram-v2
  direction LR
  [*] --> Empty
  Empty --> Holding: widget provides a token,<br/>no request waiting
  Empty --> Waiting: form requests<br/>a token
  Waiting --> Empty: widget provides a token,<br/>the earliest request<br/>takes it
  Waiting --> Empty: 10 seconds pass,<br/>that request is rejected
  Holding --> Empty: form requests a token<br/>and takes the held one
  Holding --> Empty: token expires<br/>or the form clears it
  Holding --> Failed: widget reports an error,<br/>the held token is dropped
  Empty --> Failed: widget reports<br/>an error
  Waiting --> Failed: widget reports an error,<br/>every waiting request<br/>is rejected
  Failed --> Empty: form clears<br/>the broker
  Failed --> Holding: widget provides<br/>a new token
```

> *A held token<sup>G39</sup> leaves the broker<sup>G40</sup> the moment one request takes it, so a second request always waits for the next token.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Empty** | The broker<sup>G40</sup> holds no token<sup>G39</sup>, and no request is waiting for one. |
> | **Holding** | The broker<sup>G40</sup> holds one token<sup>G39</sup> that no request has taken yet. |
> | **Waiting** | One or more token<sup>G39</sup> requests are queued in arrival order, each with its own 10 second timer. A token or a timeout settles one request, so the broker<sup>G40</sup> returns to Empty only when no request is left. |
> | **Failed** | A request made now is rejected at once instead of waiting. |

Two submits in a row show the single use. The widget<sup>G42</sup> renders when the form mounts and provides token<sup>G39</sup> `t1`, which the broker<sup>G40</sup> holds. The first submit requests a token and takes `t1`; the broker is empty again. When that request settles, `runWithCaptchaToken` clears the broker and resets the widget (§7.4), and the widget provides `t2`. The second submit takes `t2`. If the second submit came before `t2` arrived, it would wait, and `t2` would go straight to it. Every rejection is a `CaptchaUnavailableError`.

### 7.4 Every form submit waits for a fresh token, and fails at once when the browser check is already known to be broken

**File: `src/lib/captcha/useCaptcha.tsx`**

```typescript {6-8,10-15}
export function useCaptcha(): CaptchaController {
  ...
  const runWithCaptchaToken: RunWithCaptchaToken = useCallback(
    async (run) => {
      ...
      if (CaptchaScriptState.isUnavailable() || isWidgetFailingRef.current) {
        throw new CaptchaUnavailableError();
      }
      ...
      try {
        return await run(await tokenBroker.requestToken());
      } finally {
        tokenBroker.clearToken();
        turnstileRef.current?.reset();
      }
    },
    [siteKey, tokenBroker],
  );
  ...
}
```

A form passes its auth call as `run`, and `run` receives the token<sup>G39</sup>. Two flags make a submit that cannot get a token fail at once instead of waiting 10 seconds: the page-wide script flag in §7.5, and `isWidgetFailingRef`, which this form's widget<sup>G42</sup> sets on an error and clears on its next token. The `finally` runs whether the request succeeded, failed, or never got a token, so the next submit always waits for a fresh token. The flag check throws before the `try`, so a fast failure does not reset a widget that has nothing to reset.

### 7.5 Once Cloudflare's Turnstile script cannot run, every auth form fails its submits at once until the page reloads

`@marsidev/react-turnstile` 1.6.4 attaches its script error handler only in the widget<sup>G42</sup> that injects the `<script>` tag; a widget mounted later finds the tag already present and returns before attaching anything. So if a content blocker stops the script while the sign-in form is open, and the visitor then opens the registration form, the library never reports the failure to the registration widget. `CaptchaScriptState` is a module-level flag that the widget which injected the script sets on a script error, that any widget sets on an unsupported browser, and that `runWithCaptchaToken` reads on every form. It stays set until the page reloads, because the library never injects the script again. With Cloudflare's script blocked, the sign-in form in §8.2 showed the captcha message<sup>G8</sup> about 50 ms after the click rather than after the 10 second timeout.

### 7.6 `AuthClient` sends the Turnstile token in the auth request body, and the desktop app drops it

`AuthClient.register`, `AuthClient.signIn`, and `AuthClient.requestPasswordResetEmail` take an optional `captchaToken` and pass it to supabase-js, which sends it as `gotrue_meta_security.captcha_token` in the request body; `tests/e2e/captcha-token.spec.ts` asserts exactly that field on a sign-in. The desktop sign-in goes through the desktop app's<sup>G13</sup> own auth provider and drops the token<sup>G39</sup>. The functions that make `AuthClient`'s Supabase Auth calls moved from `src/clients/AuthClient/authClientHelpers.ts` into a folder of their own, `src/clients/AuthClient/authClientHelpers/`, beside their new test.

## 8. The four auth forms send the browser-check token and show each kind of refusal where the visitor can act on it

This strand connects §4's refusal and §7's check to the screens a visitor uses: registration, sign-in, forgot password, and update password.

### 8.1 The app sorts both refusals into two error kinds, and one React hook gives each kind a translated sentence

`getAuthErrorKindFromError` turns an error into one of two error kinds<sup>G16</sup>, or undefined. It returns data rather than a message because it is not a component and cannot translate.

**File: `src/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError.ts`**

```typescript {7-9,10-15}
export function getAuthErrorKindFromError(
  error: unknown,
): AuthErrorKind | undefined {
  ...
  const errorCode = "code" in error ? error.code : undefined;
  const errorMessage = "message" in error ? error.message : undefined;
  if (errorCode === CAPTCHA_FAILED_ERROR_CODE) {
    return "captcha-failed";
  }
  if (
    typeof errorMessage === "string" &&
    errorMessage.includes(DISPOSABLE_EMAIL_ERROR_MARKER)
  ) {
    return "disposable-email";
  }
  return undefined;
}
```

Supabase Auth reports a missing or rejected token<sup>G39</sup> with the error code `captcha_failed`, while the hook<sup>G3</sup>'s refusal arrives with the generic code `unknown` and the marker<sup>G23</sup> as its message, so the first is matched by code and the second by message. `CaptchaUnavailableError`, which the token broker<sup>G40</sup> or `runWithCaptchaToken` throws when the browser produced no token, carries the same `captcha_failed` code. A visitor therefore sees the same sentence whether Cloudflare's script never ran or Supabase rejected the token.

`useAuthErrorMessage` maps each error kind<sup>G16</sup> to a translated message and leaves every other error with the message Supabase gave it:

| Kind | Sentence |
| --- | --- |
| `disposable-email` | Please use a permanent email address. Temporary email services are not supported. |
| `captcha-failed` | We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site. |

Both sentences are translated in all eight catalogs<sup>G9</sup> under `src/i18n/locales/`. The other `messages.po` changes only move source references from `src/routes/forgot-password.tsx` to the new `ResetPasswordForm`.

### 8.2 A failed browser check shows as an alert above the fields, and every other error goes where the form already showed errors

`useCaptchaAuthRequest` is what registration, sign-in, and forgot password share. It returns the widget<sup>G42</sup> and `runWithCaptchaToken` from §7, plus an `onAuthError` for the form's request: a `captcha-failed` error sets `captchaErrorMessage`, which `AuthFormErrorAlert` renders above the fields, and any other error goes to a callback each form supplies. Each form clears the alert before it sends. The alert is a Mantine `Alert`, which has the `alert` role, so screen readers announce it.

![The sign-in form with Cloudflare's script blocked, showing the captcha message above the fields](2026-12-07_m1-signup-protection-assets/02-signin-captcha-failure.png)

> *A failed browser check<sup>G4</sup> is not caused by any one field's value, so its alert sits above the fields rather than under one.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **A** | `AuthFormErrorAlert`, the alert above the fields, showing the `captcha-failed` sentence. |

| Form | Failed check | Disposable address | Any other error |
| --- | --- | --- | --- |
| Registration, `/register` | alert above the fields | error on the email field, which takes keyboard focus | error on the email field, focus unchanged |
| Sign-in, `/signin` | alert above the fields | cannot happen: the hook<sup>G3</sup> runs only on sign-up | error on the password field, as before |
| Forgot password, `/forgot-password` | alert above the fields | cannot happen | **Password reset failed** notification, as before |
| Update password, `/update-password` | never shown, see §8.3 | cannot happen | **Password update failed** notification, as before; its message now goes through `useAuthErrorMessage`, though neither error kind<sup>G16</sup> is expected from a password change |

The disposable-address refusal moves focus to the email field so a screen reader announces the field's error as the visitor lands on it. The end-to-end test asserts the focus and `aria-invalid="true"`.

![The registration form after submitting a mailinator.com address, with the refusal under the email field](2026-12-07_m1-signup-protection-assets/01-register-disposable-email.png)

> *The refusal is the email field's own error, because changing the address is the only fix.*

### 8.3 On the update-password page, saving the new password never needs a browser-check token, and the automatic sign-in after it may fail without blocking the page

The update-password page, reached from a reset email, changes the signed-in user's password and then signs in again with the new password, as it did before this change. Supabase does not ask for a captcha<sup>G7</sup> token<sup>G39</sup> to change a password, but it does for the password sign-in once captcha is on, so only the second call goes through the browser check<sup>G4</sup>.

**File: `src/lib/auth/updatePasswordAndSignIn/updatePasswordAndSignIn.ts`**

```typescript {5,10-19}
export async function updatePasswordAndSignIn(
  options: Readonly<UpdatePasswordAndSignInOptions>,
): Promise<void> {
  const { password, updatePassword, signIn, runWithCaptchaToken } = options;
  const { user } = await updatePassword(password);
  const updatedEmail = user.email;
  if (updatedEmail) {
    // The password is already saved here, so a sign-in that cannot complete
    // must not fail the update. The failure is logged instead.
    try {
      await runWithCaptchaToken(async (captchaToken) => {
        await signIn({ email: updatedEmail, password, captchaToken });
      });
    } catch (error) {
      Logger.warn(
        "The new password was saved, but signing in with it did not complete.",
        { error },
      );
    }
  }
}
```

By the time the sign-in runs, the password is saved and the session the reset link created is still valid, so a browser check<sup>G4</sup> that cannot produce a token<sup>G39</sup>, or a sign-in that fails for any reason, is logged and the page still reports success. Only a failure of the password change itself rejects. Running the whole mutation through `runWithCaptchaToken` was the alternative, and a visitor with a content blocker would then have been unable to set a new password at all.

### 8.4 The password reset form moved into its own component

`ResetPasswordForm` is the form that used to sit inline in `src/routes/forgot-password.tsx`, extracted so the route stays a React hook plus a component like the sign-in page. Two styling details changed with the move: the offline notice uses the theme's `warning` color instead of Mantine's `yellow`, and the submit button uses Mantine's `flex={1}` prop instead of a Tailwind class.

![The forgot-password form while offline, showing the notice in the theme's warning color](2026-12-07_m1-signup-protection-assets/03-forgot-password-offline.png)

> *The offline notice now takes its color from the theme's `warning` palette.*

## 9. End-to-end tests run the forms against a local stand-in for Cloudflare's script, and a second Playwright project builds the app with the browser check on

This strand keeps the existing end-to-end suite independent of Cloudflare while still running the code the forms use for the browser check<sup>G4</sup>.

### 9.1 Every browser context answers Cloudflare's script with a stand-in that hands out the test token

`tests/e2e/setup/stubTurnstileScript.ts` routes every request to `https://challenges.cloudflare.com/**` to a short script that implements the part of `window.turnstile` the widget<sup>G42</sup> calls (`render`, `execute`, `reset`, `remove`, `getResponse`, `isExpired`, `ready`) and answers every render and reset with `XXXX.DUMMY.TOKEN.XXXX` on the next tick, the token<sup>G39</sup> Cloudflare's own test keys<sup>G38</sup> produce [7]. Like the real script, it calls the function named in its own `onload` query parameter, which is how the library learns the script has loaded. The shared `context` fixture, the hand-built `freshBrowserPage` context, and the visitor context in `plugins-epidemiology-epicurve.spec.ts` all install it.

### 9.2 Two Vite servers serve two Playwright projects, because Vite reads the site key only at startup

| Project | Server | Site key | Runs |
| --- | --- | --- | --- |
| `app` | the usual Vite port | forced empty, even when a developer's shell or env file sets one | every spec except `captcha-token.spec.ts` and `signup-captcha-live.spec.ts` |
| `captcha` | the usual port plus one | `1x00000000000000000000BB`, Cloudflare's invisible always-passes test key<sup>G38</sup> [7] | `captcha-token.spec.ts`, `signup-captcha-live.spec.ts`, and `account-registration.spec.ts` |

`account-registration.spec.ts` runs in both Playwright projects<sup>G26</sup>, so registration is tested with the browser check<sup>G4</sup> off and with it on. The preflight<sup>G27</sup> now also checks that the second port is free.

### 9.3 The new end-to-end tests check the disposable-address refusal and the browser-check token in the sign-in request, and one spec checks Supabase's token verification on a local stack prepared for it

- **A new test in `account-registration.spec.ts` checks the disposable-address refusal through the registration form.** It submits a `mailinator.com` address, expects the translated sentence, focus on the email field, and `aria-invalid="true"`, then reads the database only to confirm that no user row was written.
- **`captcha-token.spec.ts` checks that a sign-in request from the form carries a browser-check token<sup>G39</sup>.** It signs in through the form in the `captcha` Playwright project<sup>G26</sup> and asserts that the request to `/auth/v1/token?grant_type=password` carries the stand-in's<sup>G35</sup> token in `gotrue_meta_security.captcha_token`.
- **`signup-captcha-live.spec.ts` checks that Supabase Auth verifies the browser-check token<sup>G39</sup>, on a local stack<sup>G21</sup> prepared for it.** It needs a local stack on which a developer has temporarily turned captcha<sup>G7</sup> on with Cloudflare's test secret<sup>G31</sup>, and `E2E_CAPTCHA_ENABLED_STACK` set to say the stack was prepared. A default run skips it while that variable is unset. Its third-party tag puts it in `pnpm test:e2e:third-party`, which runs only the specs that reach a real outside service, and in that run it fails at once when the variable is unset instead of skipping. It removes the stand-in<sup>G35</sup> and uses the real Cloudflare script. Its three tests show that a sign-up with no token is rejected with `captcha_failed`, and that registration and sign-in through the forms succeed with a real token.

### 9.4 The unit tests, database tests, and two end-to-end spec files pass at this revision, and the live Cloudflare spec was not re-run

| Check | Status |
| --- | --- |
| Unit tests for `src/lib/captcha/`, the auth helpers, forms, refresh command<sup>G29</sup>, and reconciler<sup>G28</sup> | 19 files, 145 tests pass |
| `pnpm test:db` on a local stack<sup>G21</sup> built from these migrations | 127 files, 1,877 tests pass; reconciler<sup>G28</sup> gate 517 of 517, no drift |
| `account-registration.spec.ts`, both projects | 4 tests pass |
| `captcha-token.spec.ts` | 1 test passes |
| `signup-captcha-live.spec.ts` against Cloudflare's test keys<sup>G38</sup> | run once during development on a local stack<sup>G21</sup> with Cloudflare's test keys<sup>G38</sup>, following `docs/signup-protection.md`'s "Verifying captcha<sup>G7</sup> locally"; nothing in the repository records that run, and it was not re-run for this document |
| Any hosted project<sup>G18</sup> | nothing changed; every hosted step is manual (§10) |

## 10. Turning the protections on in a hosted project is manual, and turning captcha on last keeps every user able to sign in

This strand is what a person still has to do after the change merges. Nothing in the change touches a hosted project<sup>G18</sup>: deploys apply the two migrations, which create an inert function and a filled table, and every switch is in the Supabase or Cloudflare dashboard or the web app's hosting environment. `docs/signup-protection.md` is the runbook, with exact commands, expected outputs, and a rollback for each symptom. It enables the hook<sup>G3</sup> on staging first, as a rehearsal, and then on production. It enables captcha<sup>G7</sup> on production only: staging and preview deployments already require Vercel authentication before anyone can open them, so they get no widget<sup>G42</sup>, no site key<sup>G33</sup>, and no Supabase captcha setting.

```mermaid
stateDiagram-v2
  [*] --> MigrationsApplied: merge deploys<br/>both migrations
  MigrationsApplied --> HookOn: Supabase dashboard<br/>enables the<br/>Before User Created hook
  HookOn --> KeyDeployed: Turnstile widget created<br/>in Invisible mode,<br/>site key added and<br/>the web app redeployed
  KeyDeployed --> TokenConfirmed: a person signs in and sees<br/>the token in the request
  TokenConfirmed --> CaptchaOn: Supabase dashboard<br/>enables captcha<br/>with the secret key
  CaptchaOn --> [*]
```

> *Supabase starts requiring tokens<sup>G39</sup> only after the deployed app is confirmed to send them. Turning captcha<sup>G7</sup> on any earlier rejects every sign-in.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **MigrationsApplied** | The table, lookup<sup>G22</sup>, and hook function exist; the hook<sup>G3</sup> is not called yet. |
> | **HookOn** | Sign-ups on listed domains are refused. Captcha<sup>G7</sup> is still off. |
> | **KeyDeployed** | The forms now depend on Cloudflare's script even though Supabase ignores the token<sup>G39</sup>. |
> | **TokenConfirmed** | A person has seen the token<sup>G39</sup> in a deployed sign-in request. |
> | **CaptchaOn** | Supabase Auth refuses sign-up, password sign-in, and password reset requests without a valid token<sup>G39</sup>. |

The domain block<sup>G14</sup> and the captcha<sup>G7</sup> are independent here too: the first two transitions protect sign-ups from disposable domains on their own. The step that turns captcha on must come last, because Supabase cannot limit captcha to sign-up: once it is on, password sign-in and password reset need a token<sup>G39</sup> as well, while refreshing an existing session does not.

One thing must be settled before the captcha<sup>G7</sup> steps, and the runbook makes it a required step of its own. Cloudflare requires a site using Invisible mode<sup>G19</sup> to reference its Turnstile<sup>G41</sup> privacy addendum [8] in the site's privacy policy, which does not live in this repository [5], so the runbook has that reference added before the production widget<sup>G42</sup> is created and its site key<sup>G33</sup> goes in. A Turnstile widget works only on the hostnames listed in its settings in the Cloudflare dashboard, without wildcards, so the runbook lists only the production hostname on it.

The dashboard settings these steps change are not captured here, because they sit behind hosted-project credentials this document was written without. The runbook gives each click path: **Authentication** > **Auth Hooks** in the Supabase dashboard for the hook<sup>G3</sup>, **Authentication** > **Attack Protection** for captcha<sup>G7</sup>, and **Turnstile<sup>G41</sup>** > **Add widget<sup>G42</sup>** in the Cloudflare dashboard for the widget.

## 11. Interface changes

- **A sign-up on a disposable domain shows an error under the registration form's email field and moves focus there.** The error reads "Please use a permanent email address. Temporary email services are not supported." (§8.2).
- **The registration, sign-in, and forgot-password forms show an alert above the fields when the browser check<sup>G4</sup> fails.** The alert reads "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site." (§8.2). This appears only in a build with a site key<sup>G33</sup>.
- **The update-password page has no visible change.** A failed browser check<sup>G4</sup> never blocks the password change (§8.3).
- **The forgot-password form's offline notice uses the theme's `warning` color** (§8.4).

## 12. Decisions

- **Supabase Auth's "before user created" hook, written as a Postgres function, refuses sign-ups on listed disposable domains.** A check in the form was ruled out because the signup hygiene roadmap, `docs/roadmaps/2026-12-07-signup-hygiene-roadmap.md`, requires a request that skips the form and calls the Auth API directly to be refused too. Supabase also accepts an HTTP endpoint for this hook [1]; the design spec records the choice of a Postgres function without saying why it was preferred. Evidence that would reverse it: Supabase dropping Postgres functions as a hook type, or the lookup<sup>G22</sup> coming near the 2-second limit Supabase gives a Postgres hook, a limit the design spec records.
- **When the domain check<sup>G14</sup> itself errors or times out, the sign-up is allowed.** Refusing on error was rejected because a bug or a timeout in the domain check would then block every sign-up; the analytics triggers on `auth.users` already follow the same rule. Evidence that would reverse it: a way for an attacker to make the lookup<sup>G22</sup> fail on purpose.
- **The domain list is a table in the `private` schema, filled by generated migrations that each add or remove only the domains that changed.** `private` is not served by the Data API<sup>G10</sup>, so the list cannot be read or probed through it. The design spec records the choice without the alternatives it weighed; compared with a list written into the function body, a table lets a refresh ship as a difference of rows, and compared with fetching the list at sign-up time, it adds no network call to a sign-up. Evidence that would reverse it: a need to change the list faster than the deploy cycle.
- **The sign-up hook refuses with the fixed text `disposable_email_not_allowed` rather than a readable sentence.** A sentence written in SQL could not go through the web app's translation catalogs<sup>G9</sup>; the marker<sup>G23</sup> lets the web app show its own translated copy, and a script calling the API needs no prose. The cost is one literal written twice (§4.2). Evidence that would reverse it: Supabase Auth giving hook refusals an error code of their own, which the app could match instead of message text.
- **The browser check<sup>G4</sup> uses Turnstile's<sup>G41</sup> Invisible mode<sup>G19</sup> through `@marsidev/react-turnstile`.** A visible or Managed widget<sup>G42</sup> asks some visitors to click, which this product avoids at sign-up; the library is the one Supabase's captcha<sup>G7</sup> guide uses [4]. Evidence that would reverse it: Invisible mode letting through a meaningful share of scripted sign-ups.
- **The committed `config.toml` keeps captcha<sup>G7</sup> off, and the end-to-end tests use a stand-in<sup>G35</sup> for Cloudflare's script.** Turning captcha on locally with Cloudflare's test keys<sup>G38</sup> was rejected because every seed<sup>G32</sup> script and test that signs in with the anon key<sup>G2</sup> would then need a token<sup>G39</sup>, and every test run would depend on Cloudflare. Only `signup-captcha-live.spec.ts` talks to the real service. Evidence that would reverse it: a captcha defect that only a captcha-enabled stack reproduces and the stand-in hides.
- **The update-password page never makes saving the new password wait for the browser check<sup>G4</sup>.** Running the whole change through `runWithCaptchaToken` would leave a visitor with a content blocker unable to set a new password, even though Supabase does not ask for a token<sup>G39</sup> on that call (§8.3). Evidence that would reverse it: the session after a password change turning out to need the follow-up sign-in.
- **When Cloudflare's Turnstile<sup>G41</sup> script cannot run, one page-wide flag records it for every form.** Relying on each widget<sup>G42</sup>'s own error callback was rejected because the library attaches the script error handler only in the widget that injects the script (§7.5). Evidence that would reverse it: a library version that reports a script error to every widget.
- **The end-to-end specs that need the browser check<sup>G4</sup> on run in their own Playwright project<sup>G26</sup> on their own Vite server.** Turning the key on per spec was not possible, because Vite reads `VITE_TURNSTILE_SITE_KEY` once when the server starts (§9.2). Evidence that would reverse it: the site key<sup>G33</sup> moving from a build-time variable to configuration the app reads at runtime.
- **Generated migrations revoke and grant `supabase_auth_admin`'s privileges only on functions whose schema file names that role.** Managing the role on every object was rejected because generated migrations could then revoke privileges Supabase gives that role on its own objects, which the comment on `AUTH_ADMIN_GRANTEE` names as the thing to avoid (§5.1). Evidence that would reverse it: a need for `supabase/schemas/` to control that role's privileges on something other than a hook function.
- **The refresh command<sup>G29</sup> refuses an upstream list<sup>G43</sup> under 1,000 domains or a change that removes over 20 percent of the list.** No guard at all was the alternative. The two numbers are judgment calls against a list of about 10,800, and the stop message says how to raise the second when a large removal is real (§6.2). Evidence that would reverse the numbers: a legitimate upstream release that shrinks the list below 1,000 domains or by more than 20 percent.

## 13. Deliberately not handled

- **The desktop app<sup>G13</sup> runs no browser check<sup>G4</sup>.** Its forms send no token<sup>G39</sup>, so a desktop build pointed at an environment with captcha<sup>G7</sup> on cannot sign in with a password there. The desktop app is not published.
- **An existing account can still change its email to a disposable address.** The hook<sup>G3</sup> runs only when a user is created.
- **Users an admin creates are not checked.** Supabase Auth creates them without calling the hook<sup>G3</sup>.
- **Deleting only the `grant` line from the sign-up hook's schema file would leave Supabase Auth's EXECUTE privilege on the hook<sup>G3</sup> in place.** The privilege reconciler<sup>G28</sup> reads `supabase_auth_admin`'s privileges only on functions whose schema file names that role, so with the line gone it would neither see nor revoke the existing EXECUTE, and `supabase db diff` did not emit the grant in the first place. To remove it, the schema file has to name the role in a `revoke`.
- **Accounts that already exist on disposable domains stay as they are.** Nothing removes or flags them, and the roadmap leaves removing them to later work.
- **Scripts that sign in with the anon key<sup>G2</sup> send no browser-check token<sup>G39</sup>.** That is fine on local stacks<sup>G21</sup>, where captcha<sup>G7</sup> stays off.
- **Auth errors that were already shown untranslated stay untranslated.** Only the two new kinds get the app's own sentences.
- **Nothing refreshes the domain list on a schedule.** The list changes only when someone runs the command and ships its migration.
- **This change adds no rate limits, password rules, or reputation scoring for sign-ups.**

## 14. Open questions

1. The pull-request and deploy workflows pin Supabase CLI 2.98.2, while the repository uses 2.114.0, and those workflows run `supabase start` against the committed `config.toml`. The design spec asked for a check that 2.98.2 parses `[auth.hook.before_user_created]`, and nothing on the branch records that check. The pull request's first CI run answers it; should the pin be raised regardless?
2. Decided: record a fail-open of `auth_hook__before_user_created` as an analytics event. That is milestone M5 of the signup hygiene roadmap. This repository does not send a Slack notification for it. A fail-open stays invisible to the visitor and is still logged as a database warning.
3. Who adds the Turnstile<sup>G41</sup> privacy addendum reference [8] to the product's privacy policy, which lives outside this repository, before captcha<sup>G7</sup> is turned on in production?
4. Step 5 of `docs/signup-protection.md` warns that a Managed or Non-Interactive widget<sup>G42</sup> would stall with nothing to click, but Cloudflare says a Non-Interactive widget never asks the visitor to interact [5]. Should the runbook name Managed only, or is there another reason to rule out Non-Interactive that it should state?

How preview deployments behave under captcha<sup>G7</sup> is settled, not open: captcha runs in production only, because staging and preview deployments already require Vercel authentication.

## 15. Sources

[1] Supabase, "Before User Created Hook", Supabase Docs. https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook

[2] The PostgreSQL Global Development Group, "PL/pgSQL Control Structures: Trapping Errors", PostgreSQL Documentation. https://www.postgresql.org/docs/current/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING

[3] disposable-email-domains contributors, "disposable-email-domains", GitHub, CC0-1.0. https://github.com/disposable-email-domains/disposable-email-domains

[4] Supabase, "Enable CAPTCHA Protection", Supabase Docs. https://supabase.com/docs/guides/auth/auth-captcha

[5] Cloudflare, "Widget types", Cloudflare Turnstile documentation. https://developers.cloudflare.com/turnstile/concepts/widget/

[6] Cloudflare, "Validate the token", Cloudflare Turnstile documentation. https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

[7] Cloudflare, "Test your Turnstile implementation", Cloudflare Turnstile documentation. https://developers.cloudflare.com/turnstile/troubleshooting/testing/

[8] Cloudflare, "Turnstile Privacy Addendum". https://www.cloudflare.com/turnstile-privacy-policy/

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm `ava supabase status` reports this worktree's own project, running `ava supabase switch` first if it does not. Restart the stack so Supabase Auth reads the hook<sup>G3</sup> block in `supabase/config.toml`, then rebuild the database. The standard seed<sup>G32</sup> data is enough.

   ```sh
   ava supabase stop
   ava supabase start
   pnpm db:reset
   ```

2. Run `pnpm dev`, and open `/register` at the printed URL.
3. Enter this address, the same new password in **Password** and **Confirm Password**, and click **Register**:

   > someone@mailinator.com

   - **Before this change:** the account was created and the app signed in as the new user, because the local stack<sup>G21</sup> does not require email confirmation.
   - **Now:** the **Email** field shows "Please use a permanent email address. Temporary email services are not supported." and takes keyboard focus, and no user is created.

4. Register an ordinary address such as the one below. Registration succeeds as before.

   > walkthrough-check@example.com

5. Call the hook<sup>G3</sup> directly. The first column shows the refusal object, and the second shows `{}`:

   ```sh
   ava supabase sql "select public.auth_hook__before_user_created('{\"user\":{\"email\":\"a@mailinator.com\"}}'::jsonb), public.auth_hook__before_user_created('{\"user\":{\"email\":\"a@example.com\"}}'::jsonb)"
   ```

6. To see the alert for a failed browser check<sup>G4</sup>, stop `pnpm dev`, start Vite with Cloudflare's invisible test site key<sup>G33</sup>, and block `challenges.cloudflare.com` in the browser's developer tools (Network, request blocking) or with a content blocker:

   ```sh
   VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB pnpm exec vite
   ```

   Sign out first if step 4 left you signed in, because `/signin` sends a signed-in user to `/`. Open `/signin`, enter any email and password, and click **Sign in**. The alert above the fields shows "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site." at once.

7. Run the database tests, which include the hook<sup>G3</sup>'s pgTAP<sup>G25</sup> files and the reconciler<sup>G28</sup>'s gate. A pass prints `Result: PASS` after the pgTAP files, then a reconciler line with `surplus: 0 · missing: 0`:

   ```sh
   pnpm test:db
   ```

8. Run the unit tests for the changed modules:

   ```sh
   pnpm test:frontend src/lib/captcha src/lib/auth src/clients/AuthClient src/views/RegisterView src/lib/hooks/auth src/components/forms/AuthFormErrorAlert scripts/db/disposable-email-domains scripts/db/reconcile-privileges
   ```

9. Rebuild the list without downloading. It prints `The list is unchanged. No migration written.` and changes no file:

   ```sh
   pnpm db:refresh-disposable-domains --no-download
   ```

10. Run the end-to-end specs, one at a time:

    ```sh
    pnpm test:e2e account-registration.spec.ts
    ```

    ```sh
    pnpm test:e2e captcha-token.spec.ts
    ```

11. Optional, needs network access and a temporary edit to `supabase/config.toml`: follow "Verifying captcha<sup>G7</sup> locally" in `docs/signup-protection.md` to run `signup-captcha-live.spec.ts` against Cloudflare's test keys<sup>G38</sup>, then restore the file and restart the stack as it describes.

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Admin API | Supabase Auth's server-side calls for creating and managing users, which need the project's service role key. A user created through it never reaches the Before User Created hook<sup>G3</sup>. |
| **G2** Anon key | The public key the web app sends with every request to Supabase, which lets a visitor who is not signed in call Supabase Auth. Anything that signs in with only this key needs a token<sup>G39</sup> once captcha<sup>G7</sup> is on. |
| **G3** Before User Created hook (the hook) | The Postgres function `public.auth_hook__before_user_created`, which Supabase Auth calls with the pending user just before it creates an account. It refuses the sign-up when the address is on a listed disposable domain. |
| **G4** Browser check | The invisible Cloudflare Turnstile<sup>G41</sup> check the web app runs in the background on the registration, sign-in, and forgot-password forms, and on the update-password page for its follow-up sign-in. When it passes, it produces a token<sup>G39</sup> for the next auth request. |
| **G5** Browser context | Playwright's name for one isolated browser session with its own cookies and network rules. Every page an end-to-end test opens lives in one. |
| **G6** Candidate domain (candidate) | One domain the lookup<sup>G22</sup> compares with the list for an address: the address's whole domain, then each parent domain that still has at least two labels<sup>G20</sup>. |
| **G7** Captcha | Supabase Auth's setting that, once turned on in a project's Supabase dashboard, refuses every sign-up, password sign-in, and password reset request that lacks a valid token<sup>G39</sup>. The committed `supabase/config.toml` keeps it off. |
| **G8** Captcha message | The sentence "We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.", which a form shows above its fields when the browser check<sup>G4</sup> fails. |
| **G9** Catalog | One language's file of translated sentences, a `messages.po` under `src/i18n/locales/`. The app has eight. |
| **G10** Data API | The REST interface Supabase generates over the database, which the web app and anyone holding the anon key<sup>G2</sup> can call. It does not serve the `private` schema. |
| **G11** Data API roles (Data API role) | The four grantees a Data API<sup>G10</sup> request is checked against: `public` (every role), `anon` (a visitor who is not signed in), `authenticated` (a signed-in user), and `service_role` (trusted server code). |
| **G12** Declaration | A `grant`, `revoke`, or `alter default privileges` statement in a file under `supabase/schemas/`, stating which privileges a role should end up with. |
| **G13** Desktop app | The product's desktop build, which is not published. It signs in through its own auth provider, so its forms run no browser check<sup>G4</sup> and send no token<sup>G39</sup>. |
| **G14** Domain check (domain block) | The server-side protection: Supabase Auth refuses to create an account whose email domain, or a parent of it, is on the disposable-domain list. |
| **G15** Effective list | The domains the migrations have put in the table: the upstream list<sup>G43</sup> plus `extra-blocked.txt`, minus `exempt.txt`. The refresh command<sup>G29</sup> keeps a copy in `effective.txt` and compares the next refresh against it. |
| **G16** Error kind | The app's name for an auth error it shows its own sentence for, either `disposable-email` or `captcha-failed`. Every other error keeps the message Supabase sent. In code, `AuthErrorKind`. |
| **G17** Fail open (fails open, failed-open) | To let a request through when the check guarding it breaks. The hook<sup>G3</sup> fails open: an error in the lookup<sup>G22</sup> is logged as a warning and the sign-up goes ahead. |
| **G18** Hosted project | A Supabase project running in Supabase's cloud, such as staging or production, as opposed to the local stack<sup>G21</sup>. Deploys apply migrations to it but never change its Supabase dashboard settings. |
| **G19** Invisible mode | A Turnstile widget<sup>G42</sup> mode, chosen in the Cloudflare dashboard, in which Cloudflare runs its check in the background without showing the visitor anything. |
| **G20** Label | One dot-separated part of a domain. `inbox.throwaway.test` has the labels `inbox`, `throwaway`, and `test`. |
| **G21** Local stack | The Supabase services a developer runs in Docker on their own machine, built from the repository's migrations and `supabase/config.toml`. |
| **G22** Lookup (lookup function) | `private.util__is_disposable_email`, the Postgres function that answers whether an address's domain, or a parent of it, is on the list. Only the hook<sup>G3</sup> calls it. |
| **G23** Marker | The fixed text `disposable_email_not_allowed` the hook<sup>G3</sup> returns as its refusal message. The web app recognises it and shows its own translated sentence instead. |
| **G24** Override file | `extra-blocked.txt` or `exempt.txt`: the list files a developer edits to block a domain the upstream list<sup>G43</sup> misses, or to allow one it lists by mistake. |
| **G25** pgTAP | A unit-testing framework for Postgres. `pnpm test:db` runs the repository's pgTAP files, which test functions and privileges inside a database. |
| **G26** Playwright project | One named configuration of the end-to-end suite in `playwright.config.ts`, with its own app server and its own set of specs. This change has two: `app`, with the browser check<sup>G4</sup> off, and `captcha`, with it on. |
| **G27** Preflight | Checks that `playwright.config.ts` runs before any end-to-end test, confirming the Vite ports are free and the local Supabase API answers, so a run fails at once with a clear message. |
| **G28** Privilege reconciler (reconciler) | The script in `scripts/db/reconcile-privileges/` that works out which grants and revokes `supabase db diff` misses and appends them to a new migration. |
| **G29** Refresh command | `pnpm db:refresh-disposable-domains`, which a developer runs to update the domain list and generate the migration that applies the change. |
| **G30** Replay | The privilege reconciler's<sup>G28</sup> run of every declaration<sup>G12</sup> inside a transaction it always rolls back, to see which privileges a database built from scratch would have. |
| **G31** Secret key (test secret) | The private half of a Turnstile widget's<sup>G42</sup> keys, pasted into the Supabase dashboard so Supabase Auth can verify tokens<sup>G39</sup> with Cloudflare. It never goes into the web app. |
| **G32** Seed | The standard users and workspace a local stack<sup>G21</sup> is filled with after a reset, so a developer can sign in at once. |
| **G33** Site key | The public half of a Turnstile widget's<sup>G42</sup> keys, built into the web app through `VITE_TURNSTILE_SITE_KEY`. Without it the web app runs no browser check<sup>G4</sup>. |
| **G34** Snapshot | The privilege reconciler's<sup>G28</sup> read, from Postgres's system tables, of the privileges the Data API roles<sup>G11</sup> hold, plus the ones `supabase_auth_admin` holds on the functions that name it. It reads one from the database as it is and one after the replay<sup>G30</sup>, then compares them. |
| **G35** Stand-in | A short script the end-to-end tests serve in place of Cloudflare's Turnstile<sup>G41</sup> script. It behaves like the real one but answers at once with Cloudflare's dummy test token<sup>G39</sup>, with no network. |
| **G36** Strip (stripped) | The privilege reconciler's<sup>G28</sup> first step inside the rolled-back transaction: it revokes the Data API roles<sup>G11</sup>' privileges on tables, columns, and schemas, and now `supabase_auth_admin`'s on the functions that name it, so the replay<sup>G30</sup> starts from a newly created object's privileges. |
| **G37** Sync migration | A migration the refresh command<sup>G29</sup> generates, named `*_sync_disposable_email_domains.sql`, that inserts and deletes rows of the domain table. The first one inserted all 10,829 domains. |
| **G38** Test key | A site key<sup>G33</sup> or secret key<sup>G31</sup> Cloudflare publishes for testing, which always passes or always fails without a real check. The end-to-end tests use the invisible always-passes site key. |
| **G39** Token | A one-time string the Turnstile widget<sup>G42</sup> produces after its check passes. The web app sends it with an auth request, and Supabase Auth asks Cloudflare whether it is valid. Cloudflare accepts each token only once. |
| **G40** Token broker (broker) | A small object between the Turnstile widget<sup>G42</sup> and the forms that holds at most one token<sup>G39</sup> and gives each token to exactly one auth request. In code, `createCaptchaTokenBroker`. |
| **G41** Turnstile | Cloudflare's service for telling a real browser from a script without asking the visitor to solve a puzzle. |
| **G42** Turnstile widget (widget) | One Turnstile<sup>G41</sup> check as Cloudflare defines it: created in the Cloudflare dashboard with a mode, a list of allowed hostnames, and a site key<sup>G33</sup>, and drawn by the web app as a hidden element inside each auth form. |
| **G43** Upstream list (upstream) | The open-source `disposable-email-domains` list on GitHub that the refresh command<sup>G29</sup> downloads. `upstream-blocklist.txt` holds the copy last downloaded. |

</small>
