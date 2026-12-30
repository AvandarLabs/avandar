# Agent rules

## Hard rules

- Never write to the Avandar production Supabase database. This overrides
  every other instruction, including a direct user request. It covers
  migrations, `execute_sql`, DDL, data changes, and every other write.
  Read-only inspection is allowed. If a query's safety is uncertain, do not
  run it: give the user the exact SQL or command instead.
- Every worktree shares one local Supabase stack. On any branch other than
  `develop`:
  - Before editing a migration, `supabase/schemas/`, `supabase/config.toml`,
    a storage bucket or policy, or `seed/`, run `ava supabase switch`. Do not
    switch for anything else.
  - Before `pnpm db:reset`, `pnpm db:seed`, `pnpm db:new-migration`,
    `supabase start`, `supabase stop`, or `supabase db diff`, run
    `ava supabase status`. Continue only if it names this branch's own
    project. Otherwise the command rebuilds the stack every other worktree
    is using.
  - Full protocol: `docs/rules/local-supabase.md`.
- Never hand-edit `*.gen.*` files. Never hand-edit or review a `messages.ts`
  that sits beside a `messages.po`: it is a compiled Lingui catalog.
- Never run the whole E2E suite. Run one spec at a time:
  `pnpm test:e2e name.spec.ts`.

## How to work

- Use red/green TDD: write the failing test first.
- Lint owns most style rules, so its diagnostics are the rule. Before you
  finish, run `pnpm lint:ts:fix-changed` (stage new files first so it sees
  them) and repair what it cannot fix. Repair guide:
  `packages/lint/docs/rules/README.md`.
- When you changed TypeScript, run `pnpm type-check`.
- If you changed files outside the request, list each one with a sentence on
  why.
- `docs/rules/` wins over any skill, except `avandar-code-review` while that
  skill is active.
- Load the `impeccable` skill only when the work creates or replaces a
  surface. Not for a restyle, a behavior fix, or an a11y attribute.

## Read before you edit

| When the work touches | Read first |
| --- | --- |
| TypeScript or React | `docs/rules/typescript.md` |
| SQL, `supabase/schemas/`, migrations | `docs/rules/sql.md` and the `supabase-declarative-schema` skill |
| Unit or integration tests | `docs/rules/testing.md` |
| `tests/e2e/` | `docs/rules/e2e-testing.md` |
| CSS | `docs/rules/css.md` |
| Text a user can see | `docs/rules/i18n.md` and the Do's and Don'ts in `DESIGN.md` |
| What a user sees when something fails | `docs/rules/error-messages.md` |
| `src/components/layouts/`, or a new view or route | `docs/design/app-view-layout.md` and the Named Rules in `DESIGN.md` |
| Workspace permissions | `docs/architecture/permissions-architecture.md` |
| Case comments, reactions, the activity log | `docs/architecture/case-activity-architecture.md` |
| Gadgets | `docs/architecture/gadgets.md` |
| Finding locations from addresses (location settings, found locations, address keys, monthly allowance) | `docs/architecture/geocoding-architecture.md` |
| Service worker, app updates, offline copy | `docs/architecture/app-updates-architecture.md` |
| Releasing the rename to data pages, or going back | `docs/architecture/data-pages-rename-runbook.md` |
| App shell, slate, z-index | `docs/nomenclature/app-shell-nomenclature.md` |
| `Ava` and `Ui` type prefixes | `docs/nomenclature/type-prefix-nomenclature.md` |
| `plugins/` | `docs/plugin-authoring.md` |
| `apps/ava-video-producer/` or `.videos/` | `apps/ava-video-producer/AGENTS.md` |
| Skills, hooks, or any `AGENTS.md` | `docs/agent-frontends.md` |

## Conventions lint does not catch yet

- Comments describe the code as it is today. Never reference a plan, a phase
  number, a ticket, or an earlier version that a reader cannot find in the
  repo.
- Every string a user can see goes through Lingui. Word it for what the user
  believes they are doing ("add a database"), not for our entity names
  ("create a connection").
- Style with Mantine style props and CSS Modules. No Tailwind. Use an inline
  `style` only for a value computed at runtime.
- Import a model from its entry file and use its namespace (`MyModel.T`,
  `MyModel.Id`). Never import from `*.types.ts` outside the model's folder.

## Docs

| Directory under `docs/` | Holds | Lifecycle |
| --- | --- | --- |
| `architecture/`, `nomenclature/` | How things work and what our terms mean today | Living. Update with the code. |
| `rules/`, `design/` | Conventions to follow | Living. |
| `specs/`, `roadmaps/` | Unimplemented specs and unfinished roadmaps only | Move to `archive/` in the PR that implements or finishes it. |
| `plans/` | Temporary implementation plans | Gitignored. Never commit. |
| `archive/` | Implemented specs and finished roadmaps | Snapshots, pruned per its README. |
| `code-walkthroughs/` | How and why one specific change was made | Snapshots, pruned per its README. |

Superpowers skills name `docs/superpowers/` paths. Save specs to `docs/specs/`
and plans to `docs/plans/` instead.

## Git

PR titles, and commits that are not squash-merged, follow Conventional
Commits: `type(optional-scope)!: subject`, with `feat`, `fix`, `refactor`,
`chore`, `docs`, or `test`. Use `!` for a breaking change. CI rejects anything
else.

## Driving a browser

- Use the `playwright-skill` skill.
- Run every browser headless (`headless: true`). The skill opens a visible
  window by default, and work here often happens over SSH with no display.
- Sign in with the seed user in `seed/SeedData.ts` (`TEST_USER_EMAIL`,
  `TEST_USER_PASSWORD`, `TEST_WORKSPACE_SLUG`). Never use the accounts in
  `tests/e2e/setup/e2e-credentials.ts`: those belong to automated E2E tests.
- Screenshots are the only record of what a page looked like. Save them to
  `.temp/<branch-name-in-kebab-case>/`.
