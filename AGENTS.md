# Agent Rules

## Documentation

Each kind of doc has one home under `docs/`:

| Directory | Holds | Lifecycle |
| --- | --- | --- |
| `architecture/` | How a feature or product works today | Living: update with the code. Never archived. |
| `nomenclature/` | What our terms and type prefixes mean | Living, same as `architecture/`. |
| `specs/`, `roadmaps/` | Only unimplemented specs and unfinished roadmaps | Move to `archive/` when done. |
| `plans/` | Temporary implementation plans | Gitignored. Never commit. |
| `archive/` | Implemented specs and finished roadmaps | Snapshots, pruned per its README. |
| `code-walkthroughs/` | How and why one specific change was made. Not a review of a feature or product: that is `architecture/`. | Snapshots, pruned per its README. |

- Living docs always describe the present state of the code. Read the relevant
  `docs/architecture/` and `docs/nomenclature/` files before changing what
  they cover.
- In the PR that implements a spec, move it from `docs/specs/` to
  `docs/archive/`. If that PR closes out a roadmap, archive the roadmap too.
- Granular workspace permissions: `docs/architecture/permissions-architecture.md`.
- Case comments, reactions, and the case activity log:
  `docs/architecture/case-activity-architecture.md`.
- Gadgets (what a comment can link or embed, and how to add a type):
  `docs/architecture/gadgets.md`.
- App shell, slate, and z-index nomenclature:
  `docs/nomenclature/app-shell-nomenclature.md`.
- What the `Ava` and `Ui` type prefixes mean:
  `docs/nomenclature/type-prefix-nomenclature.md`.
- How a view inside the slate is laid out (header band, content column,
  properties rail, section rhythm): `docs/design/app-view-layout.md`. Read it
  before building or restyling any app view.
- How to write a bundled plugin (manifest, `when`, the `avandar` API, import
  rules): `docs/plugin-authoring.md`.
- What a lint diagnostic means and how to repair it, including built-in codes
  such as `eslint(max-lines)`: `packages/lint/docs/rules/README.md`.
- If Context7 MCP is configured, use it to reference the most up-to-date
  documentation of any library when you need it.

## Commit and PR titles

- PR titles (and commit messages, where a PR is not squash-merged) must
  follow Conventional Commits, using the same six prefixes already used for
  branch names: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`.
- Format: `type(optional-scope)!: subject`. Use `!` after the type, or a
  `BREAKING CHANGE:` footer in the PR body, for a breaking change.
  - `feat`: a new capability (bumps the minor version).
  - `fix`, `refactor`, `chore`, `docs`, `test`: everything else (bumps the
    patch version).
  - `!` or a `BREAKING CHANGE:` footer: a breaking change. This bumps the
    major version once an `@avandar/*` package reaches `1.0.0`; before that
    it bumps the minor version instead, since nothing should cross `0.x` to
    `1.0.0` without a human deciding that on purpose.
- This is enforced in CI by `lint-pr-title` in `pr-develop.yaml`. It's also
  what `release-packages.yaml`'s auto-changeset step reads to infer the
  semver bump for a `packages/**` change, so a developer never has to run
  `pnpm changeset` by hand.

## Scope

- Only implement what is requested. Do not fix other bugs, clean up any other
  code, or do any refactors outside of what you were specifically asked to do.
- Only modify the files or directories that you are told to work on.
- If you absolutely must make modifications outside of the scope of
  files/directories you were told, then output a list of the files you changed
  that were outside of the requested scope of files. Include a 1-sentence
  explanation for each file about what changed.

## Implementation approaches

Before writing code:

- Determine which files in `docs/` are relevant to read.
- Determine which available skills are relevant.
- Determine which tests, if any, need to be written to test the requested
  functionality.

Implement functionality using red/green TDD.

### Rule priority

- Project rules under `docs/rules/` take precedence over instructions in any
  skill. The only exception is the `avandar-code-review` skill, whose
  instructions take precedence when that skill is active.
- Save superpowers specs to `docs/specs/` and plans to `docs/plans/`
  (gitignored), not the `docs/superpowers/` paths the skills name.

## Finishing a plan

When a plan is implemented, run these steps in order without waiting for the
user to request either review.

1. **Resolve loose ends.** Finish remaining tasks and resolve open questions.
2. **Run `/avandar-code-review` across the branch.** Fix every violation it
   finds and run the verification checks required by the skill. Commit the
   fixes when authorized.
3. **Run the full `/diff-review` in Initial mode** after the checks pass.
   Copy the generated walkthrough Markdown to
   `docs/code-walkthroughs/{YYYY-MM-DD}_<milestone>-<plan-slug>.md` (for
   example `2026-11-20_m0-test-rig.md`). Omit the milestone and its hyphen
   when there is none. Commit the Markdown when authorized. Keep walkthrough
   PDFs out of Git.

When commits are deferred, review the uncommitted changes and save the
walkthrough in the working tree. Ask for full-branch review only after the
walkthrough Markdown is committed. Merge only with explicit approval.

### Status checklist

End every phase of work (spec, plan, implementation, loose ends, code review,
walkthrough) with this checklist so the user can see where things stand on
returning. Use `✅` for completed phases and `[ ]` for pending phases.

It is your choice, based on the scope of work, when a spec, plan, or code
walkthrough is unnecessary to produce as a deliverable. Sometimes a plan
may be necessary but a spec or walkthrough are not. There is no hard and
fast rule. Use your judgement.

Start each skipped item with `⏭️`, strike through the phase label
with `~~`, and append `(skipped)` outside the strikethrough.

Keep the last item at `❌` until each of the six phases is `✅` or `⏭️` and
any required walkthrough Markdown is committed. Then switch it to `👍` to
show the branch is ready for full-branch review.

Place the checklist before `Next Actions`. The review items refer to
`/avandar-code-review` and the walkthrough produced by the full `/diff-review`.

```markdown
- ⏭️ ~~Spec written~~ (skipped)
- ⏭️ ~~Plan written~~ (skipped)
- ✅ Implementation complete
- [ ] Resolved loose ends
- [ ] Finished avandar code review
- ⏭️ ~~Produced code walkthrough~~ (skipped)
- ❌ Ready for full-branch review, awaiting approval
```

## General Code Style & Formatting

## Comments

- Do not use em dashes (—). Prefer:
  - Periods to separate clauses.
  - A colon if the second clause is an explanation
  - A hyphen (-) as a short dash for interjected explanations where an em dash
    would have been grammatically correct otherwise.
- Do not use semi-colons where a period would be clearer by creating distinct
  sentences.
- Use block comments or docstrings to document exported or public interfaces,
  constants, objects, functions, and classes.
- Comments must describe the code as it exists today, not the external plan
  that produced it. Never reference planning artifacts a reader cannot resolve
  from the codebase: roadmap phase numbers ("Phase 3"), plan or migration step
  labels tied to a doc ("Phase A" / "Phase B"), ticket/milestone labels, or
  any sequencing that lives outside the code. A human engineer reading the
  file has no access to that plan. Describe the actual behavior instead (e.g.
  "the background parquet transcode" rather than "Phase B").
  - Exception: when the code itself implements a real multi-phase process (a
    data migration, an import/transform pipeline, a render pass), it is fine,
    and good for greppability, to name those phases, as long as the name is
    descriptive and refers to the code rather than an external plan. Use a
    real name like "CSV Import Phase" or "CSV Transform Phase", never a bare
    "Phase A" or "Phase 2". The test: could a new engineer grep the name and
    understand it from the code alone? If yes it is a code phase and allowed;
    if it only makes sense against a roadmap or spec, it is banned.

## Naming conventions

- Follow naming conventions for the language you are using.
- Use descriptive variable names with auxiliary verbs (e.g., isLoading,
  hasError).
- Avoid abbreviated names, such as `val`, use the full word `value`, unless
  this were to cause a naming collision with another variable in scope.
- Avoid vague names like `next`, `prev`, or `n`, that don't say what the
  variable actually actually holds. Always include a noun, such as `nextPage`,
  `prevRow` or `numPeople`.
- Builder functions for objects or classes should be named `create{Type}`.
  E.g. `createUser`
- Builder functions for strings or primitives should be named `build{Thing}`.
  E.g. `buildRoleKey`
- Builder functions that take some seed data to build an output should use the
  `*From{Seed}` format. E.g. `createUserFromId` or `buildKeyFromRole`
- Conversion or cast functions should use "to". E.g. `roleToDisplayLabel`
  or `app_type_to_key`.

## Functions & Logic

- Keep functions short (<= 45 lines).
- Extract logic into utility functions if:
  - The function will be too long otherwise
  - The logic will be reused

## TypeScript

[See our TypeScript rules](docs/rules/typescript.md)

### Models (`shared/models`, `src/models`)

- Import the main model entry (`$/models/.../MyModel/MyModel.ts`), not
  `MyModel.types.ts`.
- Use the model namespace and dot notation for variants and related types. Do
  not import `MyModelRead`, `MyModelId`, or other symbols from `*.types.ts` in
  app, edge, or shared utility code.
- Default read shape: `MyModel.T` (same as `MyModel.T<"Read">`)
- Other exports on the namespace: `MyModel.Id`, `MyModel.SomeEnum`, nested DTOs
  re-exported from the namespace (for example `ChatResponse.ChatGeneratedSql`).
- Exception: files inside the model folder (`*.types.ts`, parsers, modules) may
  import sibling type files as needed to define the namespace.

## SQL

[See our SQL rules](docs/rules/sql.md)

## Testing

[See our testing rules](docs/rules/testing.md)

## Supabase

To update the schema or data models, use the `supabase-declarative-schema` skill.

Every worktree uses the shared `avandar` stack by default, and most branches should
stay there. New local stacks can be built using `ava supabase switch`.

### Switch only when the branch changes what the local stack is built from

Each switch runs a full Supabase Docker stack of its own, so a switch the branch
does not need only adds load to the machine. So stick to the shared `avandar` stack
unless an isolated local instance is required (i.e. a 'switch').

Use `ava supabase switch` to create a new switch. This will set up a new local
Supabase stack and connect the current branch to that stack instead of the shared
local `avandar` stack.

A switch must be done when you are on a branch other than `develop`,
and BEFORE you edit a committed file that defines how the local stack is built:

- A migration, or any change under `supabase/schemas/`.
- Adding or removing a storage bucket, or changing a storage policy. This repo
  creates buckets in `*_STORAGE-*.sql` migrations that `[db.seed] sql_paths`
  replays after every reset.
- A change to `supabase/config.toml`, including the `[functions.*]` block a
  new edge function adds, or to the `supabase` CLI version in `package.json`,
  which changes the Docker images the stack runs.
- A change to the seed definitions under `seed/`, since verifying it takes a
  `pnpm db:reset` or `pnpm db:seed`.

Writing data is not on this list. Creating, editing, or deleting rows through
the app, a script, a test, or SQL changes what is stored in the shared
database, not how the stack is built, so it stays on the shared stack. So do
app, edge function, and server code changes, `pnpm test:db` (it runs inside
rolled-back transactions), and end-to-end tests.

`ava supabase status` advises `ava supabase switch` for every unswitched
branch other than `develop`. On a branch that changes none of the above, that
advice is expected. Do not switch just to follow it.

### Check the switch BEFORE any command that rebuilds, resets, or reseeds

This is a stop condition, not a preference. On any branch other than `develop`,
before running `pnpm db:new-migration`, `pnpm db:reset`, `pnpm db:seed`,
`supabase start`, `supabase stop`, or `supabase db diff`:

1. Run `ava supabase status`.
2. Confirm its first line says this branch is on a switched local Supabase
   database, naming the branch's own project. If it instead says
   `This is the develop local Supabase`, the worktree is on the shared
   `avandar` stack.
3. If it is not switched and the branch makes one of the changes listed above,
   run `ava supabase switch` and re-check. Do not run the command you were
   about to run until status names the branch's own project. If the branch
   makes none of those changes, it has no reason to run the command: stop and
   ask the user instead.

**Never run any of those commands from a worktree while it points at the shared
`avandar` stack.** They stop, rebuild, reset, or reseed the one stack that every
unswitched worktree is using, so the blast radius is every other branch in
progress, not just this one.

Restarting the shared stack afterwards is not guaranteed to work. Docker can
hold the host port a torn-down container released, and `supabase start` then
fails with `port is already allocated` while nothing on the host is listening
on it. The only remedy at that point is restarting Docker, which takes every
other local Supabase project down as well. A missing `ava supabase switch` has
therefore already cost a working stack, not just a bad migration.

`ava` is built from this repo, not installed separately. If it is not on
`PATH`, run `pnpm build:ava-cli`, which builds `apps/ava-cli` and symlinks it
next to `pnpm`. Do not fall back to the shared stack because the binary is
missing, and do not fake a switch by hand: never change the project id or
ports in `supabase/config.toml` (git hooks reject it), and never edit the
`ava supabase switch` block in `.env.development`.

### Migrations

- Always run `pnpm db:reset` immediately before `pnpm db:new-migration`, so the
  diff is taken against a database built only from this branch's migrations.
  All worktrees share the standard `avandar` stack until they switch. Each
  switched worktree gets its own Docker project and ports, so several
  worktrees can run `pnpm dev` at once. `supabase db diff` compares the live
  database this worktree is using against `supabase/schemas/`, so objects
  from another project look like something the declarative schema no longer
  wants,
  and the generated migration silently includes a `drop` for it. Committing
  that migration deletes another branch's work, or production's, when it runs.
  A generated migration that drops anything you did not touch is this bug until
  proven otherwise: reset, regenerate, and compare before trusting it.
- Before any change to what the local stack is built from (see "Switch only
  when the branch changes what the local stack is built from") on a branch
  other than `develop`, create an isolated local Supabase instance with
  `ava supabase switch`, even when no local Supabase instance is running.
  With no project id, the command kebab-cases the current branch: lowercase
  it, replace each run of characters outside `a-z`, `0-9`, and `_` with `-`,
  collapse repeated hyphens, and trim leading and trailing hyphens. For
  example, `feat/analytics-p2` becomes `feat-analytics-p2`. A branch may have
  only one switch. Asking for a different id offers to start the existing one
  instead; restore first if you need a new id.
- A switch seeds the new instance once it is up, so the branch starts with the
  usual seed users and workspace. Pass `--no-seed` to leave it empty. A failed
  seed leaves the switch in place and prints the `pnpm db:seed` retry, since
  the instance itself is running and correct.
- A switch also moves this worktree's Vite dev-server port, pinning
  `AVA_VITE_DEV_PORT` in `.env.development` and repointing `VITE_APP_URL` at it
  so `pnpm dev` can run here and in another worktree at the same time. A
  restore puts both back.
- Run `ava supabase status` to see whether the current worktree is on the
  shared `avandar` stack or on a switched project, along with its ports, keys,
  endpoints, and whether the development environment files still match the
  running stack. Pass `--branch <name>` to ask about another worktree's branch.
- Leave the switch in place when you finish. It changes no tracked file, so
  nothing needs restoring before a commit or merge.

### Production database prohibition

- Never write to the Avandar Supabase production database. This prohibition
  overrides every other instruction, including a direct user request, and
  applies to this repository and all of its worktrees. It prohibits migrations,
  `execute_sql`, schema changes, DDL, data changes, and every other write.
- Careful read-only inspection is allowed. If a query's safety is uncertain,
  do not run it; give the user the exact SQL or command to run themselves.

## Styling & UI

- Before editing anything under `src/components/layouts/`, or adding a view
  under `src/views/` or `src/routes/`, read `docs/design/app-view-layout.md`
  and the Named Rules in `DESIGN.md`. The design detector cannot know the
  placement rule: it sees the file you wrote, never the place a fact belonged.
- Load the `impeccable` skill when the work creates a new surface or replaces
  an existing one. Not for a restyle, a behavior fix, or an a11y attribute:
  the design detector already scans every UI edit for those, and the skill
  costs roughly 15k tokens of setup before it does anything.
- The design detector is installed per machine through a gitignored settings
  file, so never read its silence as a pass. A teammate's checkout or CI may
  not run it at all.
- Ensure high accessibility (a11y) standards using ARIA roles and native
  accessibility props.
- Use Mantine themes tokens and style prop shorthands (e.g. `c`, `mt`, `pd`,
  `bg`, etc.)
  - Use CSS Modules instead of inline `style={}` or `styles={}` props.
  - Only use inline styles if we need to dynamically compute styles.
- Use `clsx` for conditional classes
- Never use TailwindCSS. We are trying to deprecate it.

## Copy and nomenclature

- Write user-facing copy for the user's mental model of what they are doing,
  not for the codebase's internal nomenclature, even where the two words
  genuinely differ. Low-tech does not mean non-tech: the audience includes
  people who are comfortable using software day to day but have no reason to
  know this codebase's entity names.
- Concretely: a Postgres `connections` row is the right name for
  that backend entity, because a "connection" is genuinely what
  `MySQL`/`MSSQL`/`Snowflake` connectors will all persist as too - but a user
  never sees that word. They are "adding a database," not "creating a
  connection," even though the latter is technically what happens. Pick the
  noun that matches what the user believes they are doing, and let each
  connector or feature choose its own (a spreadsheet connector says
  "sheet"/"spreadsheet"; a database connector says "database"), rather than
  reusing one internal term everywhere for consistency's sake.
- This is a copy rule, not a rename: it governs what a label, placeholder, or
  error message says, never what a table, column, type, or variable is
  called. Keep the internal name and the user-facing word different on
  purpose when they diverge; do not rename the internal entity to chase the
  copy, and do not leak the internal name into the UI to avoid picking a
  separate word.
- See `DESIGN.md`'s Do's and Don'ts for the matching design-system rule.

## Internationalization

- **All displayable frontend text must be translated.** Any string a user can
  see (JSX text, and string props like `label`, `placeholder`, `title`,
  `aria-label`, toast/notification messages, error messages shown in the UI)
  must go through Lingui: `<Trans>…</Trans>` in JSX, or the `t` macro from
  `useLingui()` for strings built in component code. Never ship a bare
  user-facing string literal.
- This applies only to user-facing text. Do **not** translate log messages,
  thrown `Error` messages that are not rendered, test IDs, enum/key values,
  SQL, or other non-display strings.
- `t` is a hook macro, so it is only available inside components/hooks. When
  user-facing copy is produced by a non-component module, return structured
  data (a discriminated union or the raw values) and translate it at the
  component that displays it, rather than formatting an English string in the
  module.

## Files to ignore

- Any files of the form `*.gen.*` are autogenerated and should never be manually
  edited.
- Any `messages.ts` file colocated with a `messages.po` (e.g. under
  `src/i18n/locales/<lang>/`) is a Lingui-compiled catalog. It is autogenerated
  and should never be manually edited or reviewed without explicit user
  instruction.

## End-to-end tests with Playwright

- When testing your changes, **never** run the full suite of E2E tests all
  at once. They take too long to complete. Instead, run only the E2E tests
  that relate to the changes you made. Run them one by one.
  E.g. `pnpm test:e2e test-name.spec.ts`
- E2E tests must exercise the user-facing flow through the UI. Never bypass
  the feature under test by calling the database, RPCs, or service-role
  helpers directly. The whole point of an e2e test is to mimic the user
  experience as closely as possible: clicks, form fills, navigations.
- The only allowed direct-DB calls are for pre-test setup that exists purely
  to save time (provisioning the initial workspace, seeding the auth user,
  Polar subscription rows, etc.). If the thing the test is asserting against
  could fail in a real browser session, it must be driven through the UI.
- When a test mutates the database (roles, memberships, workspace fields,
  seeded users, etc.), it must restore prior state in `finally`, `afterEach`,
  or dedicated fixtures.
- Prefer deleting or reverting only rows that test inserted or changed
  (track ids or booleans) instead of broad resets that could harm unrelated
  developer data.
- Locally, never set a per-test timeout longer than **45 seconds**
  (`test.setTimeout` or the default in `playwright.config.ts`). Long timeouts
  make failure cycles unbearable. If a test legitimately needs more time, fix
  the underlying slowness (mock the slow path, shrink the seed data, narrow
  the assertion) instead of raising the ceiling. CI may go up to 90 seconds
  for noisier infra, but local must stay tight.

## Browser usage with Playwright

- If you need to control the browser, use the Playwright MCP.
- Development can happen over SSH, so there is no guaranteed GUI session or
  browser window that can be opened. Every browser run must be headless.
- For manual local-browser sessions, read the canonical seeded development
  credentials from `seed/SeedData.ts`: `TEST_USER_EMAIL`,
  `TEST_USER_PASSWORD`, and `TEST_WORKSPACE_SLUG`.
- Do not use the accounts in `tests/e2e/setup/e2e-credentials.ts` for manual
  browser sessions. Those accounts are dedicated to automated E2E tests.
- Take screenshots along the way, since they are the only record of what the
  page looked like. Store them in `.temp/` directory at the repo root, which
  is gitignored, inside a subdirectory named after the current branch
  (kebab-cased, in case of invalid characters) (e.g. `.temp/feat-hello-world`)

## Product videos

Video production tooling, the Motion Atlas, and sample films live in
`apps/ava-video-producer`. Before authoring a video or storyboard there or in
root `.videos/`, read that app's `AGENTS.md` and
`apps/ava-video-producer/.claude/skills/product-demo/SKILL.md`. Resolve the
producer's documented paths relative to its app directory. Run commands there
or with `pnpm --filter @avandar/ava-video-producer <command>`.

Keep company-specific storyboards, footage, research, and exports in ignored
`.videos/<project>/`. Use `video:new <project>` to create the project. Product
component previews import this worktree's source directly. Preserve ignored
video projects before removing a worktree; Git does not transfer them.
