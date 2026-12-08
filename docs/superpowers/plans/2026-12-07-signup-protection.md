# Signup Protection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reject a scripted or throwaway-address sign-up before an account is
created, without asking any real visitor to do anything extra.

**Architecture:** A Postgres "before user created" auth hook rejects any
address whose domain is in a `private` table seeded from the open-source
disposable-domain list. The web app loads Cloudflare Turnstile in Invisible
mode only when a site key is configured, and passes its token to Supabase
Auth on registration, sign-in, and password reset. End-to-end tests stub
Cloudflare's script, and one third-party spec proves real enforcement on a
captcha-enabled stack.

**Tech Stack:** Postgres (pgTAP, declarative schemas), Supabase Auth hooks,
TypeScript, React, Mantine, Lingui, `@marsidev/react-turnstile`, Vitest,
Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-signup-protection-design.md`

---

## Ground rules for every task

- **Never touch production.** No command in this plan targets a hosted
  Supabase project. Production steps are written into the runbook for a
  person to perform.
- **Switched stack only.** Tasks 1, 2, and 7 run reset, migration, or restart
  commands. Before each one, run `ava supabase status` and confirm the first
  line names this branch's own project (`feat-signup-hygiene`), not
  `the develop local Supabase`. If it names the shared stack, stop.
- **Public repository.** Code, comments, docs, and commit messages must not
  name internal company tooling, private repositories, or any notification
  system.
- **Style.** No em dashes anywhere. Arrow functions use a block body with an
  explicit `return`. Exported declarations carry a `/** ... */` docstring.
  Read `docs/rules/typescript.md`, `docs/rules/sql.md`,
  `docs/rules/testing.md`, `docs/rules/e2e-testing.md`, and
  `docs/rules/i18n.md` before writing code in the matching area.
- **Restarting the stack.** Where a step says `pnpm exec supabase stop` and
  `pnpm exec supabase start`, first run `ava supabase --help`. If it offers its
  own stop and start commands for the switched project, use those instead.
- **Lint decides.** After each task run `pnpm format` and
  `pnpm exec oxlint <changed files>`. If a lint rule disagrees with code shown
  in this plan, the lint rule wins: adjust the code, keep the behaviour.
- **Never run the whole e2e suite.** Run the named specs one at a time.
- **Test email addresses.** Any address that could receive real mail must be
  `delivered@resend.dev`. Local stacks catch mail, so `.test` and
  `avandarlabs.com` addresses are fine there.
- **Commits.** Commit in this worktree at the end of each task. Do not push,
  open a pull request, or merge.

## File structure

| Path | Responsibility |
| --- | --- |
| `supabase/schemas/01.disposable_email_domains.sql` | The `private.disposable_email_domains` table and the lookup `private.util__is_disposable_email`. |
| `supabase/schemas/02.auth_hook__before_user_created.sql` | The hook function Supabase Auth calls, and its grants. |
| `supabase/migrations/<ts>_add_disposable_email_signup_hook.sql` | Generated schema migration. |
| `supabase/migrations/<ts>_sync_disposable_email_domains.sql` | Generated data migration that fills the table. |
| `supabase/config.toml` | Enables the hook locally. Captcha stays off. |
| `supabase/tests/database/signup_protection/disposable_email_hook.test.sql` | pgTAP: lookup, hook, privileges. |
| `supabase/tests/database/signup_protection/disposable_email_domains_data.test.sql` | pgTAP: the migrations filled the table. |
| `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.ts` | Pure list logic: parse, combine, diff, render SQL. |
| `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts` | Unit tests for the pure logic and the committed list files. |
| `scripts/db/disposable-email-domains/disposable-email-domains.main.ts` | The refresh command: download, write files, write the migration. |
| `scripts/db/disposable-email-domains/{upstream-blocklist,extra-blocked,exempt,effective}.txt` | The list files. |
| `src/lib/captcha/CaptchaUnavailableError.ts` | The error for "no token", and the shared `captcha_failed` code. |
| `src/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker.ts` | Holds the current token and answers token requests with a timeout. |
| `src/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey.ts` | Decides whether captcha is active. |
| `src/lib/captcha/captcha.types.ts` | `CaptchaController` and `RunWithCaptchaToken`. |
| `src/lib/captcha/useCaptcha.tsx` | The hook the forms use. |
| `src/clients/AuthClient/authErrorToKind/authErrorToKind.ts` | Classifies an auth error into a structured kind. |
| `src/clients/AuthClient/authClientHelpers/authClientHelpers.ts` | Moved from `src/clients/AuthClient/authClientHelpers.ts`. Passes `captchaToken` through. |
| `src/lib/hooks/auth/useAuthErrorMessage.ts` | Translates a classified auth error. |
| `tests/e2e/setup/stubTurnstileScript.ts` | Answers Cloudflare's script with a local stub. |
| `tests/e2e/captcha-token.spec.ts` | Proves the sign-in request carries the token. |
| `tests/e2e/signup-captcha-live.spec.ts` | Third-party spec for a captcha-enabled stack. |
| `docs/signup-protection.md` | The runbook. |

---

### Task 1: Disposable-domain table, lookup, hook, and local config

This task is high risk: it changes the sign-up path and function privileges.

**Files:**
- Create: `supabase/tests/database/signup_protection/disposable_email_hook.test.sql`
- Create: `supabase/schemas/01.disposable_email_domains.sql`
- Create: `supabase/schemas/02.auth_hook__before_user_created.sql`
- Create (generated): `supabase/migrations/<timestamp>_add_disposable_email_signup_hook.sql`
- Modify: `supabase/config.toml` (the commented `[auth.hook.custom_access_token]` block near line 219)
- Modify (generated): `shared/types/database.types.ts`

- [ ] **Step 1: Give this branch its own local stack**

Run: `ava supabase status`
Expected first line: `This is the develop local Supabase (avandar). Branch feat/signup-hygiene uses it.`

Run: `ava supabase switch`
Then run: `ava supabase status`
Expected: the first line names a switched database for project
`feat-signup-hygiene`. If it still names the shared stack, stop and report.

Run: `pnpm fns:update-env`

If `ava` is not on `PATH`, run `pnpm build:ava-cli` first. Do not edit
`supabase/config.toml` ports or project id by hand.

- [ ] **Step 2: Write the failing database test**

Create `supabase/tests/database/signup_protection/disposable_email_hook.test.sql`:

```sql
-- The sign-up hook is the only server-side control that rejects a disposable
-- address, and it is reachable by anyone who can call the Auth API. These
-- tests pin the matching rules, the exact rejection the client recognises,
-- and the privileges that keep the function out of the Data API.
begin;

select
  plan(17);

insert into
  private.disposable_email_domains (domain)
values
  ('throwaway.test'),
  ('guardtld');

select
  is(
    private.util__is_disposable_email ('someone@throwaway.test'),
    true,
    'an address on a listed domain is disposable'
  );

select
  is(
    private.util__is_disposable_email ('someone@mx.inbox.throwaway.test'),
    true,
    'a subdomain of a listed domain is disposable'
  );

select
  is(
    private.util__is_disposable_email ('Someone@ThrowAway.TEST'),
    true,
    'matching ignores the case of the address'
  );

select
  is(
    private.util__is_disposable_email ('someone@ordinary.test'),
    false,
    'an address on an unlisted domain is not disposable'
  );

select
  is(
    private.util__is_disposable_email ('someone@host.guardtld'),
    false,
    'a listed bare top-level label does not block every domain under it'
  );

select
  is(
    private.util__is_disposable_email (null),
    false,
    'a null address is not disposable, because phone accounts have no email'
  );

select
  is(
    private.util__is_disposable_email ('not-an-email'),
    false,
    'a malformed address is not disposable rather than an error'
  );

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@ordinary.test"}}'::jsonb
    ),
    '{}'::jsonb,
    'an ordinary address is allowed with an empty object'
  );

select
  is(
    public.auth_hook__before_user_created (
      '{"user": {"email": "someone@throwaway.test"}}'::jsonb
    ),
    '{"error": {"http_code": 400, "message": "disposable_email_not_allowed"}}'::jsonb,
    'a disposable address is rejected with status 400 and the marker the app recognises'
  );

select
  is(
    public.auth_hook__before_user_created ('{"metadata": {}}'::jsonb),
    '{}'::jsonb,
    'an event that carries no email is allowed'
  );

select
  ok(
    not has_function_privilege(
      'anon',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'anon cannot call the hook through the Data API'
  );

select
  ok(
    not has_function_privilege(
      'authenticated',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'authenticated cannot call the hook through the Data API'
  );

select
  ok(
    not has_function_privilege(
      'service_role',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'service_role cannot call the hook through the Data API'
  );

select
  ok(
    has_function_privilege(
      'supabase_auth_admin',
      'public.auth_hook__before_user_created(jsonb)',
      'execute'
    ),
    'the Auth server role can call the hook'
  );

select
  ok(
    not has_function_privilege(
      'authenticated',
      'private.util__is_disposable_email(text)',
      'execute'
    ),
    'authenticated cannot call the lookup, so the list cannot be probed'
  );

select
  ok(
    not has_table_privilege(
      'authenticated',
      'private.disposable_email_domains',
      'select'
    ),
    'authenticated cannot read the domain list'
  );

select
  throws_ok(
    $$ insert into private.disposable_email_domains (domain) values ('UPPER.test') $$,
    '23514',
    null,
    'a domain that is not lower-case is rejected, so matching can stay exact'
  );

select
  *
from
  finish();

rollback;
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm exec supabase test db supabase/tests/database/signup_protection`
Expected: FAIL. The first error is that relation
`private.disposable_email_domains` does not exist.

- [ ] **Step 4: Write the table and lookup schema file**

Create `supabase/schemas/01.disposable_email_domains.sql`:

```sql
/**
 * Email domains that belong to disposable-inbox services. A sign-up whose
 * address is on one of these domains is rejected before a user is created.
 *
 * The rows are not edited by hand. They are written by generated migrations
 * that `pnpm db:refresh-disposable-domains` produces from the list files in
 * `scripts/db/disposable-email-domains/`.
 *
 * The table lives in `private`, which the Data API does not serve, and it
 * grants nothing to anybody. Only `private.util__is_disposable_email` reads
 * it.
 */
create table private.disposable_email_domains (
  domain text primary key,
  -- Matching is an exact comparison against a lower-cased address, so a
  -- stored domain in any other case could never match.
  constraint disposable_email_domains__domain_is_lower_case check (domain = lower(domain))
);

alter table private.disposable_email_domains enable row level security;

/**
 * Answers whether an email address is on a disposable domain.
 *
 * A listed domain also blocks its subdomains. The address's own domain is
 * always checked, then each parent domain, stopping before the bare top-level
 * label, so `a.b.example.com` checks `a.b.example.com`, `b.example.com`, and
 * `example.com`, never `com`.
 *
 * Never raises. A null or malformed address is simply not disposable, because
 * `auth.users.email` is nullable for phone accounts.
 *
 * @param p_email An email address, or null.
 * @returns True when the address's domain, or a parent of it, is listed.
 */
create or replace function private.util__is_disposable_email (p_email text) returns boolean as $$
  with domain_labels as (
    select string_to_array(public.util__email_domain(p_email), '.') as labels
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
set
  search_path = '';

-- Called only by the sign-up hook and by scheduled jobs, both of which run as
-- this function's owner, so no Data API role needs EXECUTE.
revoke all on function private.util__is_disposable_email (text)
from
  public,
  anon,
  authenticated,
  service_role;
```

- [ ] **Step 5: Write the hook schema file**

Create `supabase/schemas/02.auth_hook__before_user_created.sql`:

```sql
/**
 * The Supabase Auth "before user created" hook. Auth calls it with the
 * pending user on every public sign-up, before any row is written, and
 * creates the user only when it returns an empty object.
 *
 * It rejects an address on a disposable domain. The rejection message is a
 * fixed marker, not prose: the web app recognises it and shows translated
 * copy, and a script calling the Auth API directly needs no explanation.
 *
 * Fails open. A sign-up must never be blocked because this check itself
 * broke, so any error is logged as a warning and the sign-up is allowed.
 *
 * `security definer` lets it read the `private` list without that schema or
 * table granting anything to the Auth server's role. It takes no identifiers
 * from the caller and runs one indexed lookup.
 *
 * @param event The hook payload. The address is at `user.email`.
 * @returns An empty object to allow, or an `error` object to reject.
 */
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
  when others then
    raise warning 'auth_hook__before_user_created failed open: %', sqlerrm;
    return '{}'::jsonb;
end;
$$ language plpgsql security definer
set
  search_path = '';

revoke all on function public.auth_hook__before_user_created (jsonb)
from
  public,
  anon,
  authenticated,
  service_role;

-- The Auth server connects as this role. It is the only caller.
grant
execute on function public.auth_hook__before_user_created (jsonb) to supabase_auth_admin;
```

- [ ] **Step 6: Generate the migration**

Run: `ava supabase status` and confirm the switched project again.
Run: `pnpm db:reset`
Run: `pnpm db:new-migration add_disposable_email_signup_hook`

Read the generated file under `supabase/migrations/`. It must create the
table, both functions, the revokes, and the grant to `supabase_auth_admin`,
and it must drop nothing. A `drop` of any object this task did not create
means the diff ran against the wrong database: stop, run `pnpm db:reset`,
regenerate, and compare.

Do not hand-edit the generated migration.

- [ ] **Step 7: Run the database test to verify it passes**

Run: `pnpm exec supabase test db supabase/tests/database/signup_protection`
Expected: PASS, 17 assertions.

If only "the Auth server role can call the hook" fails, the generated
migration lost the grant to `supabase_auth_admin`. That is a gap in
`scripts/db/reconcile-privileges`, which compares function privileges for the
Data API roles. Do not hand-edit the migration. Stop and report the gap with
the generated file's contents, so the fix can be made in the tooling.

- [ ] **Step 8: Enable the hook in the local config**

In `supabase/config.toml`, directly above the line
`# This hook runs before a token is issued and allows you to add additional claims based on the authentication method used.`,
insert:

```toml
# Rejects a sign-up whose email domain is on the disposable list. The function
# is defined in supabase/schemas/02.auth_hook__before_user_created.sql. A
# hosted project needs the same hook enabled in its dashboard: see
# docs/signup-protection.md.
[auth.hook.before_user_created]
enabled = true
uri = "pg-functions://postgres/public/auth_hook__before_user_created"

```

In the same file, replace the comment line
`# Configure one of the supported captcha providers: \`hcaptcha\`, \`turnstile\`.`
with:

```toml
# Captcha stays off in this committed config, so local development, seeding,
# and end-to-end tests never depend on Cloudflare. To verify captcha locally,
# follow "Verifying captcha locally" in docs/signup-protection.md.
# Configure one of the supported captcha providers: `hcaptcha`, `turnstile`.
```

- [ ] **Step 9: Restart the switched stack and prove Auth calls the hook**

Run: `ava supabase status` and confirm the switched project.
Run: `pnpm exec supabase stop` then `pnpm exec supabase start`.

Then prove the wiring end to end with a temporary row. This writes only to the
switched local database:

```bash
set -a; . ./.env.development; set +a
psql "$SUPABASE_POSTGRES_URL" -c "insert into private.disposable_email_domains (domain) values ('hook-smoke.test') on conflict do nothing;"
curl -sS -i -X POST "$VITE_SUPABASE_API_URL/auth/v1/signup" \
  -H "apikey: $VITE_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"probe@hook-smoke.test","password":"Smoke-test-pass-1!"}'
psql "$SUPABASE_POSTGRES_URL" -c "delete from private.disposable_email_domains where domain = 'hook-smoke.test';"
psql "$SUPABASE_POSTGRES_URL" -Atc "select count(*) from auth.users where email = 'probe@hook-smoke.test';"
```

Expected: the `curl` response is `HTTP/1.1 400` with a JSON body whose message
is `disposable_email_not_allowed`. The final count is `0`.

Record the exact JSON body in the task report. Task 3's classifier test uses
its shape (the spec expects `{"code":400,"error_code":"unknown","msg":"disposable_email_not_allowed"}`).
If the status or the message differs, stop and report before continuing.

- [ ] **Step 10: Regenerate types and run the wider database checks**

Run: `pnpm db:gen-types`
Run: `pnpm test:db`
Expected: PASS. This also runs the privilege reconciliation gate.

- [ ] **Step 11: Format and commit**

```bash
pnpm format
git add supabase/schemas/01.disposable_email_domains.sql \
  supabase/schemas/02.auth_hook__before_user_created.sql \
  supabase/migrations supabase/config.toml \
  supabase/tests/database/signup_protection/disposable_email_hook.test.sql \
  shared/types/database.types.ts
git commit -m "feat(signup-hygiene): reject disposable email domains before user creation"
```

---

### Task 2: Domain list files, refresh command, and the data migration

**Files:**
- Create: `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.ts`
- Create: `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts`
- Create: `scripts/db/disposable-email-domains/disposable-email-domains.main.ts`
- Create: `scripts/db/disposable-email-domains/extra-blocked.txt`
- Create: `scripts/db/disposable-email-domains/exempt.txt`
- Create (generated): `scripts/db/disposable-email-domains/upstream-blocklist.txt`
- Create (generated): `scripts/db/disposable-email-domains/effective.txt`
- Create (generated): `supabase/migrations/<timestamp>_sync_disposable_email_domains.sql`
- Create: `supabase/tests/database/signup_protection/disposable_email_domains_data.test.sql`
- Modify: `package.json` (one script entry)

Upstream facts, checked on 2026-12-07: the list is at
`https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf`,
has about 10,800 lines, one lower-case domain per line, no comments, and
includes `mailinator.com`. It is published under CC0.

- [ ] **Step 1: Write the failing unit tests**

Create `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { DisposableEmailDomains } from "./DisposableEmailDomains";

describe("DisposableEmailDomains.parseDomainList", () => {
  it("returns the domains lower-cased, deduplicated, and sorted", () => {
    const fileContents = "b.example\nA.example\nb.example\n";

    expect(DisposableEmailDomains.parseDomainList(fileContents)).toEqual([
      "a.example",
      "b.example",
    ]);
  });

  it("ignores blank lines and lines that start with #", () => {
    const fileContents = "# a header\n\n  a.example  \n# trailing\n";

    expect(DisposableEmailDomains.parseDomainList(fileContents)).toEqual([
      "a.example",
    ]);
  });

  it("throws on a line that is not a plain domain, naming the line", () => {
    const fileContents = "a.example\nb.example'); drop table x; --\n";

    expect(() => {
      return DisposableEmailDomains.parseDomainList(fileContents);
    }).toThrow("b.example'); drop table x; --");
  });
});

describe("DisposableEmailDomains.computeEffectiveDomains", () => {
  it("adds the extra domains and removes the exempt ones", () => {
    const effectiveDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: ["a.example", "b.example"],
      extraBlockedDomains: ["c.example"],
      exemptDomains: ["b.example"],
    });

    expect(effectiveDomains).toEqual(["a.example", "c.example"]);
  });

  it("lets an exemption win over an extra block of the same domain", () => {
    const effectiveDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: [],
      extraBlockedDomains: ["a.example"],
      exemptDomains: ["a.example"],
    });

    expect(effectiveDomains).toEqual([]);
  });
});

describe("DisposableEmailDomains.computeDomainDelta", () => {
  it("reports the domains to add and the domains to remove", () => {
    const domainDelta = DisposableEmailDomains.computeDomainDelta({
      previousDomains: ["a.example", "b.example"],
      nextDomains: ["b.example", "c.example"],
    });

    expect(domainDelta).toEqual({
      addedDomains: ["c.example"],
      removedDomains: ["a.example"],
    });
  });
});

describe("DisposableEmailDomains.renderSyncMigrationSql", () => {
  it("returns undefined when nothing changed, so no migration is written", () => {
    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains: [],
      removedDomains: [],
    });

    expect(migrationSql).toBeUndefined();
  });

  it("inserts added domains idempotently and deletes removed ones", () => {
    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains: ["a.example", "b.example"],
      removedDomains: ["c.example"],
    });

    expect(migrationSql).toContain(
      "insert into private.disposable_email_domains (domain)\n" +
        "values\n" +
        "  ('a.example'),\n" +
        "  ('b.example')\n" +
        "on conflict (domain) do nothing;",
    );
    expect(migrationSql).toContain(
      "delete from private.disposable_email_domains\n" +
        "where domain in (\n" +
        "  'c.example'\n" +
        ");",
    );
  });

  it("splits a large insert into statements of at most 1000 rows", () => {
    const addedDomains = Array.from({ length: 2500 }, (_, domainIndex) => {
      return `d${domainIndex}.example`;
    });

    const migrationSql = DisposableEmailDomains.renderSyncMigrationSql({
      addedDomains,
      removedDomains: [],
    });

    expect(migrationSql?.match(/insert into/g)).toHaveLength(3);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test:frontend scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts`
Expected: FAIL. The module `./DisposableEmailDomains` cannot be resolved.

- [ ] **Step 3: Write the pure module**

Create `scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.ts`:

```ts
/**
 * Pure logic for the disposable email domain list: reading a list file,
 * combining the upstream list with this repository's overrides, and rendering
 * the migration that moves the database from one list to the next.
 *
 * Nothing here touches the network, the filesystem, or a database, so the
 * refresh command stays a thin shell around it.
 */

/** Rows per `insert` statement, so no single statement grows unbounded. */
const INSERT_CHUNK_SIZE = 1000;

/**
 * What a list line may contain. Domains are interpolated into SQL, and the
 * upstream file is untrusted input, so anything outside this set is refused
 * rather than escaped.
 */
const DOMAIN_PATTERN = /^[a-z0-9._-]+$/;

/** The domains a refresh adds to and removes from the database. */
export type DomainDelta = Readonly<{
  addedDomains: readonly string[];
  removedDomains: readonly string[];
}>;

function _sortedUnique(domains: readonly string[]): readonly string[] {
  return [...new Set(domains)].sort();
}

function _parseDomainList(fileContents: string): readonly string[] {
  const domains = fileContents
    .split("\n")
    .map((line) => {
      return line.trim().toLowerCase();
    })
    .filter((line) => {
      return line !== "" && !line.startsWith("#");
    });
  const invalidLine = domains.find((domain) => {
    return !DOMAIN_PATTERN.test(domain);
  });
  if (invalidLine !== undefined) {
    throw new Error(`Not a plain domain, refusing to continue: ${invalidLine}`);
  }
  return _sortedUnique(domains);
}

function _computeEffectiveDomains(
  options: Readonly<{
    upstreamDomains: readonly string[];
    extraBlockedDomains: readonly string[];
    exemptDomains: readonly string[];
  }>,
): readonly string[] {
  const exemptDomains = new Set(options.exemptDomains);
  return _sortedUnique([
    ...options.upstreamDomains,
    ...options.extraBlockedDomains,
  ]).filter((domain) => {
    return !exemptDomains.has(domain);
  });
}

function _computeDomainDelta(
  options: Readonly<{
    previousDomains: readonly string[];
    nextDomains: readonly string[];
  }>,
): DomainDelta {
  const previousDomains = new Set(options.previousDomains);
  const nextDomains = new Set(options.nextDomains);
  return {
    addedDomains: options.nextDomains.filter((domain) => {
      return !previousDomains.has(domain);
    }),
    removedDomains: options.previousDomains.filter((domain) => {
      return !nextDomains.has(domain);
    }),
  };
}

function _renderInsertStatements(addedDomains: readonly string[]): string[] {
  const chunkCount = Math.ceil(addedDomains.length / INSERT_CHUNK_SIZE);
  return Array.from({ length: chunkCount }, (_, chunkIndex) => {
    const valueRows = addedDomains
      .slice(chunkIndex * INSERT_CHUNK_SIZE, (chunkIndex + 1) * INSERT_CHUNK_SIZE)
      .map((domain) => {
        return `  ('${domain}')`;
      })
      .join(",\n");
    return (
      "insert into private.disposable_email_domains (domain)\n" +
      `values\n${valueRows}\n` +
      "on conflict (domain) do nothing;"
    );
  });
}

function _renderDeleteStatement(removedDomains: readonly string[]): string[] {
  if (removedDomains.length === 0) {
    return [];
  }
  const domainRows = removedDomains
    .map((domain) => {
      return `  '${domain}'`;
    })
    .join(",\n");
  return [
    "delete from private.disposable_email_domains\n" +
      `where domain in (\n${domainRows}\n);`,
  ];
}

function _renderSyncMigrationSql(domainDelta: DomainDelta): string | undefined {
  const statements = [
    ..._renderInsertStatements(domainDelta.addedDomains),
    ..._renderDeleteStatement(domainDelta.removedDomains),
  ];
  if (statements.length === 0) {
    return undefined;
  }
  const header =
    "-- Generated by `pnpm db:refresh-disposable-domains`. Do not edit by hand.\n" +
    "-- Brings private.disposable_email_domains in line with\n" +
    "-- scripts/db/disposable-email-domains/effective.txt.";
  return `${[header, ...statements].join("\n\n")}\n`;
}

/**
 * The disposable email domain list: parsing, combining, diffing, and
 * rendering it as a migration.
 */
export const DisposableEmailDomains = {
  /**
   * Reads a list file into sorted, unique, lower-case domains. Blank lines
   * and `#` comment lines are ignored. Throws on any other line that is not a
   * plain domain.
   */
  parseDomainList: _parseDomainList,
  /** Upstream plus extra, minus exempt. An exemption always wins. */
  computeEffectiveDomains: _computeEffectiveDomains,
  /** What to add and remove to get from one effective list to the next. */
  computeDomainDelta: _computeDomainDelta,
  /**
   * The SQL that applies a delta, or undefined when the delta is empty and no
   * migration should be written.
   */
  renderSyncMigrationSql: _renderSyncMigrationSql,
};
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test:frontend scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Create the override files**

Create `scripts/db/disposable-email-domains/extra-blocked.txt`:

```text
# Domains this product blocks at sign-up that the upstream list does not
# include. One lower-case domain per line. A listed domain also blocks its
# subdomains.
#
# After editing, run: pnpm db:refresh-disposable-domains --no-download
```

Create `scripts/db/disposable-email-domains/exempt.txt`:

```text
# Domains this product allows at sign-up even though the upstream list
# includes them. One lower-case domain per line. An exemption always wins.
#
# After editing, run: pnpm db:refresh-disposable-domains --no-download
```

- [ ] **Step 6: Write the refresh command**

Create `scripts/db/disposable-email-domains/disposable-email-domains.main.ts`:

```ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { program } from "commander";
import { DisposableEmailDomains } from "./DisposableEmailDomains/DisposableEmailDomains";

const UPSTREAM_LIST_URL =
  "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";
const UPSTREAM_COMMITS_URL =
  "https://api.github.com/repos/disposable-email-domains/disposable-email-domains/commits?path=disposable_email_blocklist.conf&per_page=1";

const LIST_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIRECTORY = join(
  LIST_DIRECTORY,
  "..",
  "..",
  "..",
  "supabase",
  "migrations",
);
const UPSTREAM_FILE = join(LIST_DIRECTORY, "upstream-blocklist.txt");
const EXTRA_BLOCKED_FILE = join(LIST_DIRECTORY, "extra-blocked.txt");
const EXEMPT_FILE = join(LIST_DIRECTORY, "exempt.txt");
const EFFECTIVE_FILE = join(LIST_DIRECTORY, "effective.txt");

const EFFECTIVE_FILE_HEADER =
  "# Generated by `pnpm db:refresh-disposable-domains`. Do not edit by hand.\n" +
  "# The list the migrations have produced so far: upstream plus extra,\n" +
  "# minus exempt.\n";

function _readDomainFile(filePath: string): readonly string[] {
  if (!existsSync(filePath)) {
    return [];
  }
  return DisposableEmailDomains.parseDomainList(readFileSync(filePath, "utf8"));
}

async function _fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": "disposable-email-domains-refresh" },
  });
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}: ${url}`);
  }
  return await response.text();
}

async function _downloadUpstreamList(): Promise<void> {
  const upstreamDomains = DisposableEmailDomains.parseDomainList(
    await _fetchText(UPSTREAM_LIST_URL),
  );
  const [latestCommit] = JSON.parse(await _fetchText(UPSTREAM_COMMITS_URL)) as [
    { sha: string },
  ];
  const header =
    "# Generated by `pnpm db:refresh-disposable-domains`. Do not edit by hand.\n" +
    "# Source: https://github.com/disposable-email-domains/disposable-email-domains\n" +
    `# Upstream commit: ${latestCommit.sha}\n` +
    "# License: CC0-1.0\n";
  writeFileSync(UPSTREAM_FILE, `${header}${upstreamDomains.join("\n")}\n`);
  console.log(`Downloaded ${upstreamDomains.length} upstream domains.`);
}

function _buildMigrationTimestamp(now: Date): string {
  return now
    .toISOString()
    .replaceAll(/[-:T]/g, "")
    .slice(0, 14);
}

function _writeSyncMigration(): void {
  const nextDomains = DisposableEmailDomains.computeEffectiveDomains({
    upstreamDomains: _readDomainFile(UPSTREAM_FILE),
    extraBlockedDomains: _readDomainFile(EXTRA_BLOCKED_FILE),
    exemptDomains: _readDomainFile(EXEMPT_FILE),
  });
  const domainDelta = DisposableEmailDomains.computeDomainDelta({
    previousDomains: _readDomainFile(EFFECTIVE_FILE),
    nextDomains,
  });
  const migrationSql = DisposableEmailDomains.renderSyncMigrationSql(domainDelta);
  if (migrationSql === undefined) {
    console.log("The list is unchanged. No migration written.");
    return;
  }
  const migrationPath = join(
    MIGRATIONS_DIRECTORY,
    `${_buildMigrationTimestamp(new Date())}_sync_disposable_email_domains.sql`,
  );
  writeFileSync(migrationPath, migrationSql);
  writeFileSync(
    EFFECTIVE_FILE,
    `${EFFECTIVE_FILE_HEADER}${nextDomains.join("\n")}\n`,
  );
  console.log(
    `Wrote ${migrationPath}: ${domainDelta.addedDomains.length} added, ` +
      `${domainDelta.removedDomains.length} removed.`,
  );
}

async function _main(): Promise<void> {
  program
    .name("pnpm db:refresh-disposable-domains")
    .description(
      "Refresh the disposable email domain list and write the migration " +
        "that applies the change. Never connects to a database.",
    )
    .option(
      "--no-download",
      "Skip the upstream download. Use after editing extra-blocked.txt or exempt.txt.",
    )
    .showHelpAfterError();
  program.parse();
  const { download: shouldDownload } = program.opts<{ download: boolean }>();

  if (shouldDownload) {
    await _downloadUpstreamList();
  }
  _writeSyncMigration();
}

await _main();
```

In `package.json`, add this entry directly after the `"db:delete-user"` line:

```json
    "db:refresh-disposable-domains": "pnpm vite-script scripts/db/disposable-email-domains/disposable-email-domains.main.ts",
```

- [ ] **Step 7: Run the refresh to generate the list files and the migration**

Run: `pnpm db:refresh-disposable-domains`
Expected output: `Downloaded <about 10800> upstream domains.` then
`Wrote .../supabase/migrations/<timestamp>_sync_disposable_email_domains.sql: <same count> added, 0 removed.`

Check the results:

```bash
grep -c . scripts/db/disposable-email-domains/effective.txt
grep -n '^mailinator.com$' scripts/db/disposable-email-domains/effective.txt
ls supabase/migrations | tail -2
```

Expected: a count near 10,800, one `mailinator.com` line, and the sync
migration sorted after `..._add_disposable_email_signup_hook.sql`.

Run it again: `pnpm db:refresh-disposable-domains --no-download`
Expected: `The list is unchanged. No migration written.`

- [ ] **Step 8: Add the committed-files consistency test**

Append to `DisposableEmailDomains.test.ts`, with the two imports added at the
top of the file:

```ts
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
```

```ts
describe("the committed list files", () => {
  const listDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");
  const readDomains = (fileName: string): readonly string[] => {
    return DisposableEmailDomains.parseDomainList(
      readFileSync(join(listDirectory, fileName), "utf8"),
    );
  };

  it("has an effective list equal to upstream plus extra, minus exempt", () => {
    const expectedDomains = DisposableEmailDomains.computeEffectiveDomains({
      upstreamDomains: readDomains("upstream-blocklist.txt"),
      extraBlockedDomains: readDomains("extra-blocked.txt"),
      exemptDomains: readDomains("exempt.txt"),
    });

    // A mismatch means an override file was edited without running
    // `pnpm db:refresh-disposable-domains --no-download`.
    expect(readDomains("effective.txt")).toEqual(expectedDomains);
  });
});
```

Run: `pnpm test:frontend scripts/db/disposable-email-domains/DisposableEmailDomains/DisposableEmailDomains.test.ts`
Expected: PASS, 10 tests.

To see this test fail for the right reason, add `zz-temp.example` to
`extra-blocked.txt`, rerun, confirm it fails, then remove the line and confirm
it passes.

- [ ] **Step 9: Write the failing data test, then apply the migration**

Create `supabase/tests/database/signup_protection/disposable_email_domains_data.test.sql`:

```sql
-- The table is filled by a generated migration, not by this test. If that
-- migration is missing or was never generated, the hook blocks nothing, and
-- every other test here would still pass because each one seeds its own rows.
begin;

select
  plan(2);

select
  ok(
    (
      select
        count(*)
      from
        private.disposable_email_domains
    ) > 1000,
    'the migrations loaded the disposable domain list'
  );

select
  is(
    private.util__is_disposable_email ('someone@mailinator.com'),
    true,
    'a well-known disposable domain from the upstream list is blocked'
  );

select
  *
from
  finish();

rollback;
```

Run: `pnpm exec supabase test db supabase/tests/database/signup_protection/disposable_email_domains_data.test.sql`
Expected: FAIL. The table is empty because the new migration is not applied.

Run: `ava supabase status` and confirm the switched project.
Run: `pnpm db:reset`
Run: `pnpm exec supabase test db supabase/tests/database/signup_protection`
Expected: PASS, both files.

- [ ] **Step 10: Validate the migrations and commit**

Run: `pnpm db:validate-migrations`
Expected: PASS. If a check rejects the generated data migration, stop and
report the check's message.

```bash
pnpm format
git add scripts/db/disposable-email-domains package.json supabase/migrations \
  supabase/tests/database/signup_protection/disposable_email_domains_data.test.sql
git commit -m "feat(signup-hygiene): seed and refresh the disposable email domain list"
```

---

### Task 3: Error classification and the captcha token broker

**Files:**
- Create: `src/lib/captcha/CaptchaUnavailableError.ts`
- Create: `src/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey.ts`
- Create: `src/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey.test.ts`
- Create: `src/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker.ts`
- Create: `src/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker.test.ts`
- Create: `src/clients/AuthClient/authErrorToKind/authErrorToKind.ts`
- Create: `src/clients/AuthClient/authErrorToKind/authErrorToKind.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { resolveCaptchaSiteKey } from "./resolveCaptchaSiteKey";

describe("resolveCaptchaSiteKey", () => {
  it("returns the site key when one is configured on the web", () => {
    expect(
      resolveCaptchaSiteKey({ siteKey: " site-key ", isDesktop: false }),
    ).toBe("site-key");
  });

  it("returns undefined when no site key is configured", () => {
    expect(
      resolveCaptchaSiteKey({ siteKey: undefined, isDesktop: false }),
    ).toBeUndefined();
  });

  it("returns undefined for a blank site key", () => {
    expect(
      resolveCaptchaSiteKey({ siteKey: "   ", isDesktop: false }),
    ).toBeUndefined();
  });

  it("returns undefined in the desktop shell even with a site key", () => {
    expect(
      resolveCaptchaSiteKey({ siteKey: "site-key", isDesktop: true }),
    ).toBeUndefined();
  });
});
```

Create `src/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { createCaptchaTokenBroker } from "./createCaptchaTokenBroker";

describe("createCaptchaTokenBroker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers a request with the token that already arrived", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    broker.provideToken("token-1");

    await expect(broker.requestToken()).resolves.toBe("token-1");
  });

  it("answers a waiting request once a token arrives", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-1");

    await expect(tokenRequest).resolves.toBe("token-1");
  });

  it("rejects a waiting request when no token arrives in time", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    await vi.advanceTimersByTimeAsync(10_000);

    await rejection;
  });

  it("rejects a waiting request when the widget reports a failure", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    broker.reportFailure();

    await rejection;
  });

  it("rejects at once when the widget has already failed", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    broker.reportFailure();

    await expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );
  });

  it("waits for a fresh token after the current one is cleared", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    broker.provideToken("token-1");
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });

  it("recovers from a failure once it is cleared and a token arrives", async () => {
    const broker = createCaptchaTokenBroker({ timeoutMs: 10_000 });
    broker.reportFailure();
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });
});
```

Create `src/clients/AuthClient/authErrorToKind/authErrorToKind.test.ts`:

```ts
import { AuthApiError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { authErrorToKind } from "./authErrorToKind";

describe("authErrorToKind", () => {
  it("classifies the sign-up hook's rejection as a disposable email", () => {
    // The shape Supabase Auth returns for the hook's rejection: the hook's
    // message verbatim, and a generic error code.
    const hookRejection = new AuthApiError(
      "disposable_email_not_allowed",
      400,
      "unknown",
    );

    expect(authErrorToKind(hookRejection)).toBe("disposable-email");
  });

  it("classifies a rejected captcha token as a captcha failure", () => {
    const captchaRejection = new AuthApiError(
      "captcha protection: request disallowed (no captcha_token found)",
      400,
      "captcha_failed",
    );

    expect(authErrorToKind(captchaRejection)).toBe("captcha-failed");
  });

  it("classifies a missing browser token as a captcha failure", () => {
    expect(authErrorToKind(new CaptchaUnavailableError())).toBe(
      "captcha-failed",
    );
  });

  it("leaves an unrelated auth error unclassified", () => {
    const invalidCredentials = new AuthApiError(
      "Invalid login credentials",
      400,
      "invalid_credentials",
    );

    expect(authErrorToKind(invalidCredentials)).toBeUndefined();
  });

  it("leaves a value that is not an error object unclassified", () => {
    expect(authErrorToKind("disposable_email_not_allowed")).toBeUndefined();
  });
});
```

If Task 1 Step 9 recorded a different wire shape than
`{"code":400,"error_code":"unknown","msg":"disposable_email_not_allowed"}`,
build `hookRejection` from the recorded shape instead.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test:frontend src/lib/captcha src/clients/AuthClient/authErrorToKind`
Expected: FAIL. None of the three modules can be resolved.

- [ ] **Step 3: Write the implementations**

Create `src/lib/captcha/CaptchaUnavailableError.ts`:

```ts
/** The error code Supabase Auth returns when it rejects a captcha token. */
export const CAPTCHA_FAILED_ERROR_CODE = "captcha_failed";

/**
 * Thrown when the browser check produced no token: the captcha script was
 * blocked, it reported an error, or it did not answer in time.
 *
 * It carries the same code Supabase Auth uses for a rejected token, so both
 * failures are classified and shown to the user the same way.
 */
export class CaptchaUnavailableError extends Error {
  readonly code = CAPTCHA_FAILED_ERROR_CODE;

  constructor() {
    super("The captcha check did not produce a token.");
    this.name = "CaptchaUnavailableError";
  }
}
```

Create `src/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey.ts`:

```ts
/**
 * Decides whether captcha is active, and with which site key.
 *
 * Captcha is active only when a site key is configured and the app is not
 * running in the desktop shell. When this returns undefined, the auth forms
 * load no captcha script and send no token.
 */
export function resolveCaptchaSiteKey(
  options: Readonly<{ siteKey: string | undefined; isDesktop: boolean }>,
): string | undefined {
  const trimmedSiteKey = (options.siteKey ?? "").trim();
  if (options.isDesktop || trimmedSiteKey === "") {
    return undefined;
  }
  return trimmedSiteKey;
}
```

Create `src/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker.ts`:

```ts
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";

/**
 * Sits between the captcha widget, which produces tokens whenever it likes,
 * and a form, which needs one token at the moment it submits.
 */
export type CaptchaTokenBroker = {
  /** The widget produced a token. Answers every waiting request. */
  provideToken: (token: string) => void;
  /** The widget reported an error. Rejects every waiting request. */
  reportFailure: () => void;
  /**
   * Forgets the current token and any failure. Call it when a token expires,
   * and after every submit, because a token can be verified only once.
   */
  clearToken: () => void;
  /**
   * Resolves with the current token, or with the next one to arrive. Rejects
   * with `CaptchaUnavailableError` when the widget has failed or when no
   * token arrives within the timeout.
   */
  requestToken: () => Promise<string>;
};

type TokenWaiter = {
  resolve: (token: string) => void;
  reject: (error: CaptchaUnavailableError) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

/** Creates a broker whose token requests give up after `timeoutMs`. */
export function createCaptchaTokenBroker(
  options: Readonly<{ timeoutMs: number }>,
): CaptchaTokenBroker {
  let currentToken: string | undefined = undefined;
  let hasFailed = false;
  let tokenWaiters: TokenWaiter[] = [];

  const takeTokenWaiters = (): TokenWaiter[] => {
    const takenWaiters = tokenWaiters;
    tokenWaiters = [];
    takenWaiters.forEach((tokenWaiter) => {
      clearTimeout(tokenWaiter.timeoutId);
    });
    return takenWaiters;
  };

  return {
    provideToken: (token) => {
      currentToken = token;
      hasFailed = false;
      takeTokenWaiters().forEach((tokenWaiter) => {
        tokenWaiter.resolve(token);
      });
    },
    reportFailure: () => {
      currentToken = undefined;
      hasFailed = true;
      takeTokenWaiters().forEach((tokenWaiter) => {
        tokenWaiter.reject(new CaptchaUnavailableError());
      });
    },
    clearToken: () => {
      currentToken = undefined;
      hasFailed = false;
    },
    requestToken: () => {
      if (currentToken !== undefined) {
        return Promise.resolve(currentToken);
      }
      if (hasFailed) {
        return Promise.reject(new CaptchaUnavailableError());
      }
      return new Promise<string>((resolve, reject) => {
        const tokenWaiter: TokenWaiter = {
          resolve,
          reject,
          timeoutId: setTimeout(() => {
            tokenWaiters = tokenWaiters.filter((waiter) => {
              return waiter !== tokenWaiter;
            });
            reject(new CaptchaUnavailableError());
          }, options.timeoutMs),
        };
        tokenWaiters = [...tokenWaiters, tokenWaiter];
      });
    },
  };
}
```

Create `src/clients/AuthClient/authErrorToKind/authErrorToKind.ts`:

```ts
import { CAPTCHA_FAILED_ERROR_CODE } from "@/lib/captcha/CaptchaUnavailableError";

/**
 * The auth failures the app explains in its own translated words. Every
 * other auth error is shown as Supabase worded it.
 */
export type AuthErrorKind = "disposable-email" | "captcha-failed";

/**
 * The message the sign-up hook returns for a disposable address. The same
 * literal is written in `supabase/schemas/02.auth_hook__before_user_created.sql`,
 * and the two must stay identical.
 */
export const DISPOSABLE_EMAIL_ERROR_MARKER = "disposable_email_not_allowed";

/**
 * Classifies an auth error into a kind the UI can translate, or undefined
 * when the error is not one of them.
 *
 * It returns data instead of a message because this module is not a
 * component and cannot translate.
 */
export function authErrorToKind(error: unknown): AuthErrorKind | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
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

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test:frontend src/lib/captcha src/clients/AuthClient/authErrorToKind`
Expected: PASS, 16 tests across three files.

- [ ] **Step 5: Lint, format, and commit**

```bash
pnpm format
pnpm exec oxlint src/lib/captcha src/clients/AuthClient/authErrorToKind
git add src/lib/captcha src/clients/AuthClient/authErrorToKind
git commit -m "feat(signup-hygiene): classify signup rejections and broker captcha tokens"
```

---

### Task 4: Turnstile dependency, `useCaptcha`, and the auth client pass-through

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml` (new dependency)
- Modify: `.env.example`
- Create: `src/lib/captcha/captcha.types.ts`
- Create: `src/lib/captcha/useCaptcha.tsx`
- Move: `src/clients/AuthClient/authClientHelpers.ts` to `src/clients/AuthClient/authClientHelpers/authClientHelpers.ts`
- Create: `src/clients/AuthClient/authClientHelpers/authClientHelpers.test.ts`
- Modify: `src/clients/AuthClient/AuthClient.ts`
- Modify: `src/routes/forgot-password.tsx` (one call site)

- [ ] **Step 1: Add the dependency and confirm its API**

Run: `pnpm add @marsidev/react-turnstile`

Open `node_modules/@marsidev/react-turnstile/dist/index.d.ts` and confirm
these, which the code below relies on:

- a `Turnstile` component and a `TurnstileInstance` type are exported,
- `Turnstile` accepts `siteKey`, `onSuccess(token: string)`, `onError`,
  `onExpire`, and `options` with `size: "invisible"`,
- `TurnstileInstance` has `reset()`.

If any name differs in the installed version, use the installed name and keep
the behaviour. Also note the script URL the library loads (expected:
`https://challenges.cloudflare.com/turnstile/v0/api.js` with `render=explicit`
and an `onload=<callback name>` query parameter). Task 6's stub depends on it.

- [ ] **Step 2: Document the environment variable**

In `.env.example`, directly after the `VITE_GOOGLE_PICKER_APP_ID=` line,
insert:

```bash

# Cloudflare Turnstile site key for the invisible captcha on the registration,
# sign-in, and password reset forms. Not a secret. Leave it empty to turn
# captcha off in the app: no Cloudflare script loads and no token is sent,
# which is what a local stack expects. See docs/signup-protection.md.
VITE_TURNSTILE_SITE_KEY=
```

No change to `src/vite-env.d.ts` is needed: `vite/client` already types every
`VITE_` variable, and `resolveCaptchaSiteKey` narrows the value.

- [ ] **Step 3: Write the failing auth client test**

Move the helpers file first, so the test sits beside its module:

```bash
mkdir -p src/clients/AuthClient/authClientHelpers
git mv src/clients/AuthClient/authClientHelpers.ts \
  src/clients/AuthClient/authClientHelpers/authClientHelpers.ts
```

In `src/clients/AuthClient/AuthClient.ts`, change both imports of
`@/clients/AuthClient/authClientHelpers` to
`@/clients/AuthClient/authClientHelpers/authClientHelpers`.

Run: `grep -rn "AuthClient/authClientHelpers\"" src shared apps tests`
Expected: no remaining import of the old path.

Create `src/clients/AuthClient/authClientHelpers/authClientHelpers.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  registerUser,
  requestPasswordResetEmail,
  signInWithPassword,
} from "./authClientHelpers";

const supabaseAuth = vi.hoisted(() => {
  return {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    resetPasswordForEmail: vi.fn(),
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: supabaseAuth };
      },
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return false;
    },
  };
});

describe("authClientHelpers on the web", () => {
  beforeEach(() => {
    supabaseAuth.signUp.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });
    supabaseAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "user-1" }, session: {} },
      error: null,
    });
    supabaseAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
  });

  it("sends the captcha token with a registration", async () => {
    await registerUser({
      email: "person@example.com",
      password: "a-password",
      captchaToken: "token-1",
    });

    expect(supabaseAuth.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: "token-1" },
    });
  });

  it("sends the captcha token with a password sign-in", async () => {
    await signInWithPassword(
      {
        email: "person@example.com",
        password: "a-password",
        captchaToken: "token-1",
      },
      { isManuallySignedOut: false },
    );

    expect(supabaseAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: "token-1" },
    });
  });

  it("sends the captcha token with a password reset request", async () => {
    await requestPasswordResetEmail({
      email: "person@example.com",
      captchaToken: "token-1",
    });

    expect(supabaseAuth.resetPasswordForEmail).toHaveBeenCalledWith(
      "person@example.com",
      expect.objectContaining({ captchaToken: "token-1" }),
    );
  });

  it("sends no captcha token when captcha is inactive", async () => {
    await registerUser({
      email: "person@example.com",
      password: "a-password",
    });

    expect(supabaseAuth.signUp).toHaveBeenCalledWith({
      email: "person@example.com",
      password: "a-password",
      options: { captchaToken: undefined },
    });
  });
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `pnpm test:frontend src/clients/AuthClient/authClientHelpers/authClientHelpers.test.ts`
Expected: FAIL. `signUp` is called without `options`, and
`requestPasswordResetEmail` receives an object where it expects a string.

- [ ] **Step 5: Pass the token through the auth client**

In `src/clients/AuthClient/authClientHelpers/authClientHelpers.ts`, replace
`requestPasswordResetEmail` with:

```ts
/**
 * Sends a password reset email via Supabase Auth. `captchaToken` is required
 * by the server once captcha is enabled on the project.
 */
export async function requestPasswordResetEmail(resetParams: {
  email: string;
  captchaToken?: string;
}): Promise<void> {
  const { email, captchaToken } = resetParams;
  const { error } = await AvaSupabase.db().auth.resetPasswordForEmail(email, {
    redirectTo: `${import.meta.env.VITE_APP_URL}/update-password`,
    captchaToken,
  });
  if (error) {
    throw error;
  }
}
```

In `signInWithPassword`, change the parameter type and the web branch. The
desktop branch is unchanged and ignores the token:

```ts
/**
 * Signs in a user via desktop AuthProvider or Supabase Auth. The desktop
 * shell ignores `captchaToken`: its sign-in does not run through the browser
 * check.
 */
export async function signInWithPassword(
  signInParams: { email: string; password: string; captchaToken?: string },
  state: AuthClientState,
): Promise<{ user: User; session: Session; weakPassword?: WeakPassword }> {
  const { email, password, captchaToken } = signInParams;
```

```ts
  const { data, error } = await AvaSupabase.db().auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
```

Replace the start of `registerUser` with:

```ts
/**
 * Registers a new user via Supabase Auth. `captchaToken` is required by the
 * server once captcha is enabled on the project.
 */
export async function registerUser(registerParams: {
  email: string;
  password: string;
  captchaToken?: string;
}): Promise<{ user: User }> {
  const { email, password, captchaToken } = registerParams;
  const { error, data } = await AvaSupabase.db().auth.signUp({
    email,
    password,
    options: { captchaToken },
  });
```

In `src/clients/AuthClient/AuthClient.ts`, update the three members of the
`AuthClient` type:

```ts
  /** Sends a password reset email to the user. */
  requestPasswordResetEmail: (resetParams: {
    email: string;
    captchaToken?: string;
  }) => Promise<void>;
```

```ts
  /** Signs in a user. */
  signIn: (signInParams: {
    email: string;
    password: string;
    captchaToken?: string;
  }) => Promise<{ user: User; session: Session; weakPassword?: WeakPassword }>;
  /** Registers a new user. */
  register: (registerParams: {
    email: string;
    password: string;
    captchaToken?: string;
  }) => Promise<{ user: User }>;
```

In `src/routes/forgot-password.tsx`, change the one call so the file still
compiles. Task 5 adds the token:

```ts
      await AuthClient.requestPasswordResetEmail({ email: values.email });
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm test:frontend src/clients/AuthClient`
Expected: PASS, including the existing `AuthClient.test.ts`.

- [ ] **Step 7: Write the captcha hook**

Create `src/lib/captcha/captcha.types.ts`:

```ts
import type { ReactElement } from "react";

/**
 * Runs one auth request with a captcha token.
 *
 * The callback receives the token, or undefined when captcha is inactive.
 * The captcha is reset after the callback settles, whatever the outcome,
 * because a token can be verified only once.
 *
 * Rejects with `CaptchaUnavailableError`, without calling the callback, when
 * captcha is active but no token could be obtained.
 */
export type RunWithCaptchaToken = <Result>(
  run: (captchaToken: string | undefined) => Promise<Result>,
) => Promise<Result>;

/** What an auth form needs from the captcha. */
export type CaptchaController = {
  /**
   * The element the form must render. It is invisible. Null when captcha is
   * inactive.
   */
  captchaWidget: ReactElement | null;
  runWithCaptchaToken: RunWithCaptchaToken;
};
```

Create `src/lib/captcha/useCaptcha.tsx`:

```tsx
import { isDesktop } from "$/platform/isDesktop";
import { Turnstile } from "@marsidev/react-turnstile";
import { useCallback, useRef, useState } from "react";
import { createCaptchaTokenBroker } from "@/lib/captcha/createCaptchaTokenBroker/createCaptchaTokenBroker";
import { resolveCaptchaSiteKey } from "@/lib/captcha/resolveCaptchaSiteKey/resolveCaptchaSiteKey";
import type {
  CaptchaController,
  RunWithCaptchaToken,
} from "@/lib/captcha/captcha.types";
import type { TurnstileInstance } from "@marsidev/react-turnstile";

/**
 * How long a submit waits for the browser check before giving up. The check
 * starts when the form mounts, so a token is normally ready long before this.
 */
const CAPTCHA_TOKEN_TIMEOUT_MS = 10_000;

/**
 * Gives an auth form an invisible Cloudflare Turnstile check.
 *
 * Captcha is active only when `VITE_TURNSTILE_SITE_KEY` is set and the app is
 * not in the desktop shell. When inactive, `captchaWidget` is null, nothing
 * loads from Cloudflare, and `runWithCaptchaToken` passes undefined.
 */
export function useCaptcha(): CaptchaController {
  const siteKey = resolveCaptchaSiteKey({
    siteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
    isDesktop: isDesktop(),
  });
  const turnstileRef = useRef<TurnstileInstance | null>(null);
  const [tokenBroker] = useState(() => {
    return createCaptchaTokenBroker({ timeoutMs: CAPTCHA_TOKEN_TIMEOUT_MS });
  });

  const runWithCaptchaToken: RunWithCaptchaToken = useCallback(
    async (run) => {
      if (siteKey === undefined) {
        return await run(undefined);
      }
      try {
        return await run(await tokenBroker.requestToken());
      } finally {
        tokenBroker.clearToken();
        turnstileRef.current?.reset();
      }
    },
    [siteKey, tokenBroker],
  );

  const captchaWidget =
    siteKey === undefined ? null : (
      <Turnstile
        ref={turnstileRef}
        siteKey={siteKey}
        options={{ size: "invisible" }}
        onSuccess={(token) => {
          tokenBroker.provideToken(token);
        }}
        onError={() => {
          tokenBroker.reportFailure();
        }}
        onExpire={() => {
          tokenBroker.clearToken();
        }}
      />
    );

  return { captchaWidget, runWithCaptchaToken };
}
```

This hook has no unit test of its own. Its logic lives in the two tested
modules it composes, and Task 6's `captcha-token.spec.ts` proves the whole
chain in a real browser.

- [ ] **Step 8: Type-check, lint, format, and commit**

Run: `pnpm exec tsc -b --noEmit`
Expected: no errors.

```bash
pnpm format
pnpm exec oxlint src/lib/captcha src/clients/AuthClient src/routes/forgot-password.tsx
git add package.json pnpm-lock.yaml .env.example src/lib/captcha \
  src/clients/AuthClient src/routes/forgot-password.tsx
git commit -m "feat(signup-hygiene): add the invisible captcha hook and pass its token to auth"
```

---

### Task 5: Wire the three forms and the translated messages

**Files:**
- Modify: `tests/e2e/account-registration.spec.ts`
- Create: `src/lib/hooks/auth/useAuthErrorMessage.ts`
- Modify: `src/views/RegisterView/RegisterView.types.ts`
- Modify: `src/views/RegisterView/useRegisterUser.ts`
- Modify: `src/views/RegisterView/useRegistrationForm.ts`
- Modify: `src/views/RegisterView/RegistrationForm.tsx`
- Modify: `src/components/forms/SignInForm.tsx`
- Modify: `src/routes/signin.tsx`
- Modify: `src/routes/forgot-password.tsx`
- Modify (generated): `src/i18n/locales/*/messages.po`, `src/i18n/locales/*/messages.ts`

- [ ] **Step 1: Write the failing end-to-end assertion**

In `tests/e2e/account-registration.spec.ts`, add this import below the
existing ones:

```ts
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
```

Add this test inside the existing `test.describe("account registration", ...)`
block, after the existing test:

```ts
  test("shows the permanent-address message and creates no user for a disposable domain", async ({
    page,
  }) => {
    test.skip(
      _isSelfRegistrationDisabled(),
      "Self-registration is disabled (VITE_FEATURE_FLAGS includes disable-self-registration).",
    );

    const uniqueSuffix = Date.now();
    // mailinator.com is on the upstream disposable list, which the
    // migrations load into the local database.
    const email = `e2e-disposable-${uniqueSuffix}@mailinator.com`;
    const password = `E2E-register-pass-${uniqueSuffix}!`;

    try {
      await page.goto("/register");

      await page.getByLabel("Email").fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.locator('input[name="confirmPassword"]').fill(password);
      await page.getByRole("button", { name: "Register" }).click();

      await expect(
        page.getByText(
          "Please use a permanent email address. Temporary email services are not supported.",
        ),
      ).toBeVisible({ timeout: LONG_WAIT });

      // The database is read only as an oracle: the rejection must have
      // happened before any user row was written.
      const { data: userId } = await createSupabaseAdminClient().rpc(
        "util__get_user_id_by_email",
        { p_email: email },
      );
      const hasUser = typeof userId === "string" && userId !== "";
      expect(hasUser).toBe(false);
    } finally {
      await cleanupTestUser(email);
    }
  });
```

The form performs no domain check of its own, so a rejection seen here can
only come from the server hook.

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test:e2e account-registration.spec.ts`
Expected: the new test FAILS because the page shows the raw marker
`disposable_email_not_allowed` under the email field, not the sentence. The
existing "creates a new account" test still passes.

If the new test fails for another reason (for example the user was created),
stop: the hook or the data migration from Tasks 1 and 2 is not active on this
stack.

- [ ] **Step 3: Write the message hook**

Create `src/lib/hooks/auth/useAuthErrorMessage.ts`:

```ts
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useCallback } from "react";
import { authErrorToKind } from "@/clients/AuthClient/authErrorToKind/authErrorToKind";
import type { AuthErrorKind } from "@/clients/AuthClient/authErrorToKind/authErrorToKind";
import type { MessageDescriptor } from "@lingui/core";

const AUTH_ERROR_KIND_MESSAGES: Readonly<
  Record<AuthErrorKind, MessageDescriptor>
> = {
  "disposable-email": msg`Please use a permanent email address. Temporary email services are not supported.`,
  "captcha-failed": msg`We could not verify your browser. Please try again. If this keeps happening, turn off content blockers for this site.`,
};

/**
 * Returns a function that turns an auth error into the text to show.
 *
 * An error the app classifies gets the app's own translated sentence. Any
 * other error keeps the message Supabase gave it, as before.
 */
export function useAuthErrorMessage(): (error: Error) => string {
  const { i18n } = useLingui();

  return useCallback(
    (error: Error): string => {
      const authErrorKind = authErrorToKind(error);
      return authErrorKind === undefined
        ? error.message
        : i18n._(AUTH_ERROR_KIND_MESSAGES[authErrorKind]);
    },
    [i18n],
  );
}
```

- [ ] **Step 4: Wire the registration form**

In `src/views/RegisterView/RegisterView.types.ts`, change the import line and
add one member to `RegistrationFormController`:

```ts
import type { FormType } from "@avandar/ui/hooks";
import type { FormEvent, ReactElement } from "react";
```

```ts
/** State and actions consumed by the registration form components. */
export type RegistrationFormController = {
  registrationForm: FormType<RegistrationFormValues>;
  onFormSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  isOnline: boolean;
  isRegistrationPending: boolean;
  isRegistrationSuccess: boolean;
  /** The invisible captcha element to render inside the form, or null. */
  captchaWidget: ReactElement | null;
};
```

Replace `src/views/RegisterView/useRegisterUser.ts` with:

```ts
import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { notifySuccess } from "@/utils/notifications/notify";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type {
  RegistrationFormValues,
  RegistrationMutationController,
} from "@/views/RegisterView/RegisterView.types";

/** Submits registration credentials and exposes the resulting UI state. */
export function useRegisterUser(
  options: Readonly<{
    onError: (error: Error) => void;
    runWithCaptchaToken: RunWithCaptchaToken;
  }>,
): RegistrationMutationController {
  const { onError, runWithCaptchaToken } = options;
  const { t } = useLingui();
  const [isRegistrationSuccess, setIsRegistrationSuccess] = useState(false);
  const [sendRegistrationRequest, isRegistrationPending] = useMutation({
    mutationFn: async (
      values: Pick<RegistrationFormValues, "email" | "password">,
    ) => {
      await runWithCaptchaToken((captchaToken) => {
        return AuthClient.register({
          email: values.email,
          password: values.password,
          captchaToken,
        });
      });
    },
    onSuccess: () => {
      setIsRegistrationSuccess(true);
      notifySuccess({
        title: t`Please check your email`,
        message: t`A confirmation email has been sent to your email address.`,
      });
    },
    onError,
  });

  return {
    sendRegistrationRequest,
    isRegistrationPending,
    isRegistrationSuccess,
  };
}
```

In `src/views/RegisterView/useRegistrationForm.ts`, add two imports:

```ts
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage";
```

Add these two lines directly after `const { t } = useLingui();`:

```ts
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
```

Replace the `useRegisterUser(...)` call with:

```ts
  } = useRegisterUser({
    onError: (error) => {
      registrationForm.setFieldError("email", authErrorToMessage(error));
    },
    runWithCaptchaToken,
  });
```

Add `captchaWidget` to the returned object:

```ts
  return {
    registrationForm,
    onFormSubmit,
    isOnline,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
  };
```

In `src/views/RegisterView/RegistrationForm.tsx`, add `captchaWidget` to the
destructured controller and render it as the last child of the `Stack`:

```tsx
  const {
    registrationForm,
    onFormSubmit,
    isOnline,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
  } = useRegistrationForm();
```

```tsx
        <RegistrationActions
          isOnline={isOnline}
          isRegistrationPending={isRegistrationPending}
          isRegistrationSuccess={isRegistrationSuccess}
        />
        {captchaWidget}
      </Stack>
```

- [ ] **Step 5: Run the end-to-end assertion to verify it passes**

Run: `pnpm test:e2e account-registration.spec.ts`
Expected: PASS, both tests.

- [ ] **Step 6: Wire the sign-in form**

In `src/components/forms/SignInForm.tsx`, add a prop and render it:

```tsx
type Props = {
  form: UseFormReturnType<SignInFormValues>;
  isSignInPending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** The invisible captcha element, or null when captcha is inactive. */
  captchaWidget: ReactNode;
};

/** Email and password sign-in form rendered inside the `/signin` route. */
export function SignInForm({
  form,
  isSignInPending,
  onSubmit,
  captchaWidget,
}: Readonly<Props>): ReactNode {
```

```tsx
        <Link to="/forgot-password">
          <Trans>Forgot your password?</Trans>
        </Link>
        {captchaWidget}
      </Stack>
```

In `src/routes/signin.tsx`, add two imports:

```ts
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage";
```

In `useSignInForm`, add these two lines directly after
`const navigate = useNavigate();`:

```ts
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
```

Replace the `mutationFn` and `onError` of the mutation, and the hook's return:

```ts
    mutationFn: (values: { email: string; password: string }) => {
      return runWithCaptchaToken((captchaToken) => {
        return AuthClient.signIn({
          email: values.email,
          password: values.password,
          captchaToken,
        });
      });
    },
```

```ts
    onError: (error) => {
      form.setFieldError("password", authErrorToMessage(error));
    },
```

```ts
  return { form, onFormSubmit, isSignInPending, captchaWidget };
```

In `SignInPage`, destructure and pass it:

```tsx
  const { form, onFormSubmit, isSignInPending, captchaWidget } = useSignInForm(
    searchParams.redirect,
  );
```

```tsx
      <SignInForm
        form={form}
        isSignInPending={isSignInPending}
        onSubmit={onFormSubmit}
        captchaWidget={captchaWidget}
      />
```

- [ ] **Step 7: Wire the forgot-password form**

In `src/routes/forgot-password.tsx`, add two imports:

```ts
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage";
```

In `useForgotPasswordForm`, add these two lines directly after
`const { t } = useLingui();`:

```ts
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
```

Replace the `mutationFn`, and the `message` line inside `onError`:

```ts
    mutationFn: async (values: { email: string }) => {
      await runWithCaptchaToken((captchaToken) => {
        return AuthClient.requestPasswordResetEmail({
          email: values.email,
          captchaToken,
        });
      });
    },
```

```ts
        message: authErrorToMessage(error),
```

Return the widget from the hook, destructure it in `ForgotPasswordPage`, and
render it as the last child of the form's `Stack`:

```ts
  return { form, onFormSubmit, isResetPasswordPending, captchaWidget };
```

```tsx
  const { form, onFormSubmit, isResetPasswordPending, captchaWidget } =
    useForgotPasswordForm(isOnline);
```

```tsx
            </Button>
          </Group>
          {captchaWidget}
        </Stack>
```

- [ ] **Step 8: Extract and compile the translations**

Run: `pnpm i18n:extract`
Run: `pnpm i18n:compile`

Confirm both new sentences appear in `src/i18n/locales/en/messages.po` with a
`#: src/lib/hooks/auth/useAuthErrorMessage.ts` reference.

Run: `pnpm translations --help`
If that command exists and translates untranslated strings, run it as its help
describes so the seven other locales get the two sentences. If it is missing
or its credentials are not configured, leave the other locales' `msgstr`
empty, which falls back to English, and say so in the task report.

Never hand-edit `messages.ts`.

- [ ] **Step 9: Verify, format, and commit**

Run: `pnpm exec tsc -b --noEmit`
Run: `pnpm i18n:check`
Run: `pnpm test:e2e account-registration.spec.ts`
Run: `pnpm test:e2e login.spec.ts`
Expected: all pass.

```bash
pnpm format
pnpm exec oxlint src/lib/hooks/auth src/views/RegisterView \
  src/components/forms/SignInForm.tsx src/routes/signin.tsx \
  src/routes/forgot-password.tsx tests/e2e/account-registration.spec.ts
git add src tests/e2e/account-registration.spec.ts
git commit -m "feat(signup-hygiene): run the auth forms through the invisible captcha"
```

---

### Task 6: End-to-end captcha stub, site key, and specs

**Files:**
- Create: `tests/e2e/captcha-token.spec.ts`
- Create: `tests/e2e/setup/stubTurnstileScript.ts`
- Modify: `tests/e2e/fixtures/e2e.fixture.ts` (two places, near lines 115 and 149)
- Modify: `playwright.config.ts` (the first `webServer` entry's `env`)
- Create: `tests/e2e/signup-captcha-live.spec.ts`

- [ ] **Step 1: Write the failing token spec**

Create `tests/e2e/captcha-token.spec.ts`:

```ts
import { expect, test } from "./fixtures/e2e.fixture";

test.describe("captcha token", () => {
  test("the sign-in request carries the token the captcha produced", async ({
    page,
    e2eWorkerDb,
  }) => {
    const signInRequestPromise = page.waitForRequest((request) => {
      return (
        request.method() === "POST" &&
        request.url().includes("/auth/v1/token") &&
        request.url().includes("grant_type=password")
      );
    });

    await page.goto("/signin", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email").fill(e2eWorkerDb.primaryUser.email);
    await page
      .getByRole("textbox", { name: "Password" })
      .fill(e2eWorkerDb.primaryUser.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    const signInRequest = await signInRequestPromise;
    const requestBody = signInRequest.postDataJSON() as {
      gotrue_meta_security?: { captcha_token?: string };
    };

    // The token the stubbed Turnstile script hands out. Its presence proves
    // the whole chain: the widget rendered, the form waited for it, and the
    // auth client put it where Supabase Auth reads it.
    expect(requestBody.gotrue_meta_security?.captcha_token).toBe(
      "XXXX.DUMMY.TOKEN.XXXX",
    );
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test:e2e captcha-token.spec.ts`
Expected: FAIL. `captcha_token` is undefined, because no site key is set and
captcha is inactive.

- [ ] **Step 3: Write the stub**

Create `tests/e2e/setup/stubTurnstileScript.ts`:

```ts
import type { BrowserContext } from "@playwright/test";

/** Every request for Cloudflare's Turnstile script and its resources. */
export const TURNSTILE_URL_PATTERN = "https://challenges.cloudflare.com/**";

/**
 * Cloudflare's "always passes, invisible" test site key. The stub ignores it.
 * It is set so the app treats captcha as active, and so the third-party spec
 * that removes the stub gets a key the real script accepts on any hostname.
 */
export const E2E_TURNSTILE_SITE_KEY = "1x00000000000000000000BB";

/** The token Cloudflare's test site keys produce. The stub hands out the same one. */
export const E2E_TURNSTILE_DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";

/**
 * A stand-in for Cloudflare's script. It implements the part of the
 * `window.turnstile` API the app's widget uses, and answers every render and
 * reset with the dummy token on the next tick.
 *
 * The real script announces itself by calling the function named in its own
 * `onload` query parameter, so the stand-in does the same.
 */
const TURNSTILE_STUB_SCRIPT = `
(() => {
  const dummyToken = ${JSON.stringify(E2E_TURNSTILE_DUMMY_TOKEN)};
  const widgetOptionsById = new Map();
  let nextWidgetNumber = 0;

  const succeed = (widgetId) => {
    const widgetOptions = widgetOptionsById.get(widgetId);
    if (widgetOptions && typeof widgetOptions.callback === "function") {
      setTimeout(() => {
        widgetOptions.callback(dummyToken);
      }, 0);
    }
  };
  const succeedMatching = (widgetId) => {
    if (widgetOptionsById.has(widgetId)) {
      succeed(widgetId);
      return;
    }
    widgetOptionsById.forEach((_, knownWidgetId) => {
      succeed(knownWidgetId);
    });
  };

  window.turnstile = {
    render: (_container, widgetOptions) => {
      const widgetId = "stub-widget-" + nextWidgetNumber;
      nextWidgetNumber += 1;
      widgetOptionsById.set(widgetId, widgetOptions || {});
      succeed(widgetId);
      return widgetId;
    },
    execute: (widgetId) => {
      succeedMatching(widgetId);
    },
    reset: (widgetId) => {
      succeedMatching(widgetId);
    },
    remove: (widgetId) => {
      widgetOptionsById.delete(widgetId);
    },
    getResponse: () => {
      return dummyToken;
    },
    isExpired: () => {
      return false;
    },
    ready: (onReady) => {
      onReady();
    },
  };

  const ownScriptUrl = document.currentScript && document.currentScript.src;
  const onloadName = ownScriptUrl
    ? new URL(ownScriptUrl).searchParams.get("onload")
    : null;
  if (onloadName && typeof window[onloadName] === "function") {
    window[onloadName]();
  }
})();
`;

/**
 * Answers every Cloudflare Turnstile request with a local stand-in, so no
 * spec depends on Cloudflare.
 *
 * The auth forms run an invisible captcha whenever a site key is set, and the
 * end-to-end web server sets one. Without this stub every sign-in in the
 * suite would wait on a third-party host, and a blocking job must not reach
 * one. With it, every spec still runs the app's captcha code path.
 *
 * `signup-captcha-live.spec.ts` removes this route to talk to the real
 * service on a captcha-enabled stack.
 */
export async function stubTurnstileScript(
  context: BrowserContext,
): Promise<void> {
  await context.route(TURNSTILE_URL_PATTERN, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: TURNSTILE_STUB_SCRIPT,
    });
  });
}
```

If Task 4 Step 1 found that the installed library loads a different script URL
or reads a different global, adjust the pattern and the stand-in to match.

- [ ] **Step 4: Install the stub and set the site key**

In `tests/e2e/fixtures/e2e.fixture.ts`, add the import beside the existing
`stubFeaturebaseSdk` import:

```ts
import { stubTurnstileScript } from "../setup/stubTurnstileScript";
```

In the `context` fixture, add the call after `stubFeaturebaseSdk(context)`:

```ts
    await installDuckDbExtensionCache(context);
    await stubFeaturebaseSdk(context);
    await stubTurnstileScript(context);
    await use(context);
```

In the `freshBrowserPage` fixture, add the same call after its
`stubFeaturebaseSdk(context)` line:

```ts
      await installDuckDbExtensionCache(context);
      await stubFeaturebaseSdk(context);
      await stubTurnstileScript(context);
```

Run: `grep -rn "stubFeaturebaseSdk(" tests/e2e`
Every place that installs the Featurebase stub on a context must now install
the Turnstile stub too. If the grep shows a place this plan did not list, add
the call there as well.

In `playwright.config.ts`, add the import beside the other e2e setup imports:

```ts
import { E2E_TURNSTILE_SITE_KEY } from "./tests/e2e/setup/stubTurnstileScript";
```

In the first `webServer` entry, add the variable to `env`:

```ts
      env: {
        ...(process.env as Record<string, string>),
        VITE_FEATURE_FLAGS: e2eFeatureFlags,
        // Turns the app's invisible captcha on for every spec. The shared
        // fixture answers Cloudflare's script locally, so this adds no
        // network dependency.
        VITE_TURNSTILE_SITE_KEY: E2E_TURNSTILE_SITE_KEY,
      },
```

- [ ] **Step 5: Run the specs to verify they pass**

Run each on its own:

```bash
pnpm test:e2e captcha-token.spec.ts
pnpm test:e2e login.spec.ts
pnpm test:e2e account-registration.spec.ts
```

Expected: all PASS.

Prove no request reached Cloudflare. Temporarily change the stub's `fulfill`
body to an empty string, rerun `pnpm test:e2e captcha-token.spec.ts`, and
confirm it now fails with a missing token. That shows the app is talking to
the stub and nothing else. Restore the body and confirm it passes again.

- [ ] **Step 6: Write the live third-party spec**

Create `tests/e2e/signup-captcha-live.spec.ts`:

```ts
import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { cleanupTestUser } from "./helpers/cleanupTestUser";
import { createE2ESupabaseAnonClient } from "./helpers/supabase";
import { LONG_WAIT } from "./helpers/timeouts";
import {
  E2E_THIRD_PARTY_TAG,
  E2eThirdPartyMode,
} from "./setup/E2eThirdPartyMode/E2eThirdPartyMode";
import { TURNSTILE_URL_PATTERN } from "./setup/stubTurnstileScript";

/**
 * Runs against a local stack that has captcha ENABLED with Cloudflare's test
 * secret, and against the real Cloudflare script. See "Verifying captcha
 * locally" in `docs/signup-protection.md` for how to prepare that stack.
 *
 * `E2E_CAPTCHA_ENABLED_STACK` states that the stack was prepared. On an
 * ordinary stack these tests would fail for the wrong reason, so a default
 * run skips them and a third-party run without the variable fails loudly.
 */
test.describe("captcha enforcement on a captcha-enabled stack", () => {
  test.beforeEach(async ({ context }) => {
    E2eThirdPartyMode.requireEnv({
      test,
      variableNames: ["E2E_CAPTCHA_ENABLED_STACK"],
    });
    await context.unroute(TURNSTILE_URL_PATTERN);
  });

  test(
    "rejects a sign-up request that carries no captcha token",
    { tag: E2E_THIRD_PARTY_TAG },
    async () => {
      const email = `e2e-no-token-${Date.now()}@avandarlabs.com`;

      try {
        // Sent straight to the Auth API on purpose. The form always sends a
        // token, and a request without one is exactly what a script does.
        const { error } = await createE2ESupabaseAnonClient().auth.signUp({
          email,
          password: `E2E-no-token-pass-${Date.now()}!`,
        });

        expect(error?.code).toBe("captcha_failed");
      } finally {
        await cleanupTestUser(email);
      }
    },
  );

  test(
    "registers an ordinary address through the form with a real token",
    { tag: E2E_THIRD_PARTY_TAG },
    async ({ page }) => {
      const uniqueSuffix = Date.now();
      const email = `e2e-captcha-live-${uniqueSuffix}@avandarlabs.com`;
      const password = `E2E-captcha-live-pass-${uniqueSuffix}!`;

      try {
        await page.goto("/register");
        await page.getByLabel("Email").fill(email);
        await page.locator('input[name="password"]').fill(password);
        await page.locator('input[name="confirmPassword"]').fill(password);
        await page.getByRole("button", { name: "Register" }).click();

        await expect(page).not.toHaveURL(/\/register/, { timeout: LONG_WAIT });
      } finally {
        await cleanupTestUser(email);
      }
    },
  );

  test(
    "signs in through the form with a real token",
    { tag: E2E_THIRD_PARTY_TAG },
    async ({ page, e2eWorkerDb }) => {
      await signInWithEmailPassword(page, {
        email: e2eWorkerDb.primaryUser.email,
        password: e2eWorkerDb.primaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });
    },
  );
});
```

Confirm `createE2ESupabaseAnonClient` is exported from
`tests/e2e/helpers/supabase.ts`. If it is not exported, export it.

- [ ] **Step 7: Verify the live spec skips on an ordinary run**

Run: `pnpm test:e2e signup-captcha-live.spec.ts`
Expected: three tests SKIPPED, with the reason naming
`E2E_CAPTCHA_ENABLED_STACK`. Task 7 runs them for real.

- [ ] **Step 8: Format, lint, and commit**

```bash
pnpm format
pnpm exec oxlint tests/e2e/captcha-token.spec.ts \
  tests/e2e/signup-captcha-live.spec.ts tests/e2e/setup/stubTurnstileScript.ts \
  tests/e2e/fixtures/e2e.fixture.ts playwright.config.ts
git add tests/e2e playwright.config.ts
git commit -m "test(signup-hygiene): stub the captcha script in e2e and add the live captcha spec"
```

---

### Task 7: Live captcha verification, runbook, and roadmap

This task is high risk: it restarts the local stack with changed auth
settings and writes the production instructions.

**Files:**
- Create: `docs/signup-protection.md`
- Modify: `docs/roadmaps/2026-12-07-signup-hygiene-roadmap.md`
- Temporarily modify, then restore: `supabase/config.toml`

- [ ] **Step 1: Enable captcha on the switched stack, uncommitted**

Run: `ava supabase status` and confirm the switched project. If it names the
shared stack, stop.

In `supabase/config.toml`, replace the three commented lines

```toml
# [auth.captcha]
# enabled = true
# provider = "hcaptcha"
# secret = ""
```

with Cloudflare's "always passes" test secret:

```toml
[auth.captcha]
enabled = true
provider = "turnstile"
secret = "1x0000000000000000000000000000000AA"
```

Run: `pnpm exec supabase stop` then `pnpm exec supabase start`.

This edit is never committed. Step 4 reverts it.

- [ ] **Step 2: Check the wire behaviour with curl**

```bash
set -a; . ./.env.development; set +a
curl -sS -i -X POST "$VITE_SUPABASE_API_URL/auth/v1/signup" \
  -H "apikey: $VITE_SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d '{"email":"captcha-probe@avandarlabs.com","password":"Probe-pass-1!"}'
```

Expected: `HTTP/1.1 400` and a body with `"error_code":"captcha_failed"`.

```bash
curl -sS -i -X POST "$VITE_SUPABASE_API_URL/auth/v1/signup" \
  -H "apikey: $VITE_SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d '{"email":"captcha-probe@mailinator.com","password":"Probe-pass-1!","gotrue_meta_security":{"captcha_token":"XXXX.DUMMY.TOKEN.XXXX"}}'
```

Expected: `HTTP/1.1 400` and the message `disposable_email_not_allowed`. This
shows a valid token does not bypass the domain block.

Record both response bodies in the task report. If either status, error code,
or message differs from the spec's "Verified facts" table, stop and report:
the classifier in Task 3 depends on them.

- [ ] **Step 3: Run the live spec**

```bash
E2E_CAPTCHA_ENABLED_STACK=1 pnpm test:e2e:third-party signup-captcha-live.spec.ts
```

Expected: three tests PASS. This is the proof for the roadmap criterion
"on a stack with captcha enabled, a sign-up without a valid captcha token is
rejected", and for "a sign-up with an ordinary address and a valid token
succeeds".

If the registration or sign-in test fails because the widget never produces a
token, capture a headless screenshot into `.temp/feat-signup-hygiene/` and
the browser console output, then stop and report. Do not weaken the spec.

- [ ] **Step 4: Restore the stack**

```bash
git checkout -- supabase/config.toml
git status --short supabase/config.toml
```

Expected: no output from `git status`. The hook block from Task 1 is still in
the file, and the captcha block is commented again.

Run: `ava supabase status`, then `pnpm exec supabase stop` and
`pnpm exec supabase start`.

Run: `pnpm test:e2e login.spec.ts`
Expected: PASS, which shows the stack is back to its committed state.

- [ ] **Step 5: Check Cloudflare's disclosure terms for an Invisible widget**

Read Cloudflare's current Turnstile documentation on widget types
(`https://developers.cloudflare.com/turnstile/concepts/widget/`) and the
Turnstile terms linked from it. Find out whether an Invisible widget requires
the site to disclose Turnstile in its privacy policy or to link Cloudflare's
privacy terms. Write the finding, with the URL it came from, into the
"Before you start" list of the runbook in the next step. If the documents do
not say, write that they do not say and that a person should confirm.

- [ ] **Step 6: Write the runbook**

Create `docs/signup-protection.md`:

````markdown
# Signup protection

How the product rejects scripted and throwaway-address sign-ups, how to
maintain it, and the manual steps for hosted environments.

Design: `docs/superpowers/specs/2026-12-07-signup-protection-design.md`.

## How it works

Two controls run on every public sign-up. Neither asks the visitor to do
anything.

| Control | Where | What it rejects |
| --- | --- | --- |
| Disposable-domain block | `public.auth_hook__before_user_created`, a Postgres function Supabase Auth calls before it creates a user | An address whose domain, or a parent of it, is in `private.disposable_email_domains` |
| Invisible captcha | Cloudflare Turnstile in the browser, verified by Supabase Auth | A sign-up, sign-in, or password reset request without a valid browser token |

The hook fails open: if the check itself errors, the sign-up is allowed.

The web app runs the captcha only when `VITE_TURNSTILE_SITE_KEY` is set and
it is not in the desktop shell. Without the key the forms behave as if captcha
did not exist.

Supabase cannot limit captcha to sign-up. Once it is enabled on a project,
password sign-in and password reset require a token too.

## Refreshing the domain list

The list files live in `scripts/db/disposable-email-domains/`:

| File | Edit by hand? | Purpose |
| --- | --- | --- |
| `upstream-blocklist.txt` | No | The vendored open-source list (CC0), with its upstream commit in the header. |
| `extra-blocked.txt` | Yes | Domains to block that upstream does not list. |
| `exempt.txt` | Yes | Domains to allow even though upstream lists them. An exemption always wins. |
| `effective.txt` | No | What the migrations have produced so far. |

To pull the latest upstream list:

```bash
pnpm db:refresh-disposable-domains
```

To apply an edit to `extra-blocked.txt` or `exempt.txt` without downloading:

```bash
pnpm db:refresh-disposable-domains --no-download
```

Either command writes a migration under `supabase/migrations/` that holds only
the difference, and updates `effective.txt`. It never connects to a database.
Review the migration, commit it with the list files, and let it reach staging
and production through the normal deploy, like any other migration.

A real customer blocked by mistake is fixed the same way: add the domain to
`exempt.txt`, run the `--no-download` command, and ship the migration.

## Verifying captcha locally

The committed `supabase/config.toml` keeps captcha off, so nothing in local
development or in the end-to-end gate depends on Cloudflare. To prove real
enforcement, enable it temporarily on a branch's own switched stack. Never
commit the enabled block, and never do this on the shared stack.

1. Run `ava supabase status` and confirm the branch is on its own switched
   project.
2. In `supabase/config.toml`, replace the commented `[auth.captcha]` block
   with:

   ```toml
   [auth.captcha]
   enabled = true
   provider = "turnstile"
   secret = "1x0000000000000000000000000000000AA"
   ```

   That is Cloudflare's public "always passes" test secret.
3. Restart the stack: `pnpm exec supabase stop`, then `pnpm exec supabase start`.
4. Run the live spec:

   ```bash
   E2E_CAPTCHA_ENABLED_STACK=1 pnpm test:e2e:third-party signup-captcha-live.spec.ts
   ```

5. Restore: `git checkout -- supabase/config.toml`, then restart the stack
   again.

While captcha is enabled, scripts and helpers that sign in with the anon key
and no token are rejected. That is expected, and it is why the block is not
committed.

## Hosted environments: manual steps

These steps change a hosted project's settings. A person performs them.
Automated agents do not.

Run the whole list for staging first, then for production.

### Before you start

- The change that adds the hook function and the domain list must already be
  deployed to the environment. The migrations create both. Until step 1 below,
  the hook is inert.
- The desktop app sends no captcha token. After step 5 it cannot sign in to
  that environment until desktop captcha support exists.
- CLOUDFLARE_DISCLOSURE_FINDING

### Steps, in order

1. **Enable the sign-up hook.** Supabase dashboard, the project,
   Authentication, Hooks, "Add hook", "Before User Created hook". Choose
   hook type Postgres, schema `public`, function
   `auth_hook__before_user_created`, then save.

   Verify with a request that creates nothing:

   ```bash
   curl -sS -X POST "$SUPABASE_URL/auth/v1/signup" \
     -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
     -d '{"email":"probe@mailinator.com","password":"Probe-pass-1!"}'
   ```

   Expected: status 400 with the message `disposable_email_not_allowed`.

2. **Create the Turnstile widget.** Cloudflare dashboard, Turnstile, "Add
   widget". Name it after the environment, add the web app's hostname for that
   environment, and choose widget mode **Invisible**. Create it, then copy the
   Site Key and the Secret Key. The secret goes only into Supabase in step 5.

3. **Give the web app the site key.** In the web app's hosting project
   (Vercel): Settings, Environment Variables, add `VITE_TURNSTILE_SITE_KEY`
   with the Site Key as its value, scoped to this environment. Save, then
   redeploy the latest deployment for that environment so the build picks the
   variable up.

4. **Confirm the app sends a token.** Open the deployed sign-in page with the
   browser's network panel open and sign in. The request to
   `/auth/v1/token?grant_type=password` must have a
   `gotrue_meta_security.captcha_token` value in its body. Do not continue
   until it does.

5. **Enable captcha in Supabase.** Supabase dashboard, the project,
   Authentication, Attack Protection (older dashboards: Settings,
   Authentication, Bot and Abuse Protection). Turn on "Enable Captcha
   protection", choose Turnstile, paste the Secret Key, and save.

   This step must come last. Enabling it before step 4 succeeds locks every
   user out of sign-in.

6. **Verify.** Sign in through the deployed app: it must succeed. Then send a
   sign-up with no token, using the approved test address:

   ```bash
   curl -sS -X POST "$SUPABASE_URL/auth/v1/signup" \
     -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
     -d '{"email":"delivered@resend.dev","password":"Probe-pass-1!"}'
   ```

   Expected: status 400 with error code `captcha_failed`, and no new user. If
   it returns a user instead, captcha is not enforcing: delete that user in
   the dashboard under Authentication, Users, and recheck step 5.

### Rollback

Neither rollback needs a deploy.

- **Captcha:** turn off "Enable Captcha protection" and save. The app keeps
  sending tokens, and Supabase ignores them.
- **Domain block:** disable the hook under Authentication, Hooks.
````

Replace the line `- CLOUDFLARE_DISCLOSURE_FINDING` with the finding from
Step 5, written as one or two plain sentences that include the source URL.
No placeholder may remain in the committed file:

Run: `grep -n "CLOUDFLARE_DISCLOSURE_FINDING" docs/signup-protection.md`
Expected: no output.

Before committing, check the dashboard labels in steps 1, 2, and 5 against
Supabase's and Cloudflare's current documentation, and correct any label that
has changed.

- [ ] **Step 7: Update the roadmap**

In `docs/roadmaps/2026-12-07-signup-hygiene-roadmap.md`, change the M1 row of
the Milestone Overview table to:

```markdown
| M1 | Signup protection | - | None | M2, M4 | Done. [Spec](../superpowers/specs/2026-12-07-signup-protection-design.md), [plan](../superpowers/plans/2026-12-07-signup-protection.md), [runbook](../signup-protection.md). The hosted-environment steps in the runbook are still to be performed by a person. |
```

- [ ] **Step 8: Run the full verification set**

Run each and confirm it passes:

```bash
pnpm exec tsc -b --noEmit
pnpm lint
pnpm i18n:check
pnpm test:frontend src/lib/captcha src/clients/AuthClient scripts/db/disposable-email-domains
ava supabase status
pnpm test:db
pnpm test:e2e captcha-token.spec.ts
pnpm test:e2e login.spec.ts
pnpm test:e2e account-registration.spec.ts
```

Report any failure with its output. Do not mark the task complete on a
failing check.

- [ ] **Step 9: Commit**

```bash
pnpm format
git add docs/signup-protection.md docs/roadmaps/2026-12-07-signup-hygiene-roadmap.md
git commit -m "docs(signup-hygiene): add the signup protection runbook and mark M1 done"
```

---

## Final review

After Task 7, review the whole branch from its base (`develop`) against the
spec, then follow the repository's finishing sequence: the Avandar code
review, then the review walkthrough. Do not push, open a pull request, or
merge without an explicit request.

## Spec coverage

| Spec section | Task |
| --- | --- |
| Table, lookup function, hook function, local configuration | 1 |
| Domain list source, files, refresh script | 2 |
| Captcha configuration and module | 3, 4 |
| Auth client | 4 |
| Forms and messages | 5 |
| End-to-end stub, site key, existing specs, new assertion | 5, 6 |
| Live spec and acceptance criteria | 6, 7 |
| Runbook and roadmap | 7 |
