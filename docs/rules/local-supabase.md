# Local Supabase rules

Every worktree uses one shared local Supabase stack, named `avandar`, unless
it switches to a stack of its own with `ava supabase switch`. These rules say
when to switch and what must never run against the shared stack. Writing the
schema and its migrations is covered by the `supabase-declarative-schema`
skill and [`sql.md`](sql.md).

## Stay on the shared stack unless the branch changes how it is built

Each switch runs a full Supabase Docker stack of its own, so a switch the
branch does not need only adds load to the machine. Most branches should stay
on the shared stack.

On a branch other than `develop`, switch **before** you edit a committed file
that defines how the local stack is built:

- A migration, or any change under `supabase/schemas/`.
- Adding or removing a storage bucket, or changing a storage policy. This
  repo creates buckets in `*_STORAGE-*.sql` migrations that
  `[db.seed] sql_paths` replays after every reset.
- A change to `supabase/config.toml`, including the `[functions.*]` block a
  new edge function adds, or to the `supabase` CLI version in `package.json`,
  which changes the Docker images the stack runs.
- A change to the seed definitions under `seed/`, since verifying it takes a
  `pnpm db:reset` or `pnpm db:seed`.

Switch even when no local Supabase instance is running.

Writing data is not on this list. Creating, editing, or deleting rows through
the app, a script, a test, or SQL changes what is stored in the shared
database, not how the stack is built, so it stays on the shared stack. So do
app, edge function, and server code changes, `pnpm test:db` (it runs inside
rolled-back transactions), and end-to-end tests.

`ava supabase status` advises `ava supabase switch` for every unswitched
branch other than `develop`. On a branch that changes none of the above, that
advice is expected. Do not switch just to follow it.

## Commands that change the local stack

These pnpm commands run `require-local-supabase.sh --mutating` before any
side effects, including deleting a migration file.

- `pnpm db:reset` and `pnpm db:seed`
- `pnpm db:new-migration` and `pnpm db:apply-migrations`
- `pnpm db:down-migration` and `pnpm db:redo-migration`

Outside `develop`, the guard requires an active local switch for this branch
and worktree. It reads the same backup manifest and effective project ID as
`ava supabase status` and checks the switched ports. A project ID alone is
insufficient. If the guard refuses, check `ava supabase status` and clear
conflicting shell variables. Run `ava supabase switch` only if the branch
needs one of the changes listed above.

A detached HEAD or missing Git checkout blocks local mutations. GitHub
Actions can use its runner's local stack on a detached checkout. Setting
`CI=true` alone grants no exception.

**Do not bypass the guard as an agent.** For an intentional change to the
shared local stack, a developer can prefix a single command with
`AVA_ALLOW_SHARED_SUPABASE=1`. This affects every unswitched worktree. Never
export the override or save it in an env file.

`pnpm test:db` can still run on the shared stack. All seven commands refuse
a hosted switch, including on `develop`, in CI, and with the local override.
Use `ava supabase restore` to return to a local project.

## Check raw Supabase commands manually

Raw `supabase start`, `supabase stop`, and `supabase db diff` bypass the
guard. Outside `develop`, run `ava supabase status` before each one. Proceed
only when it names this branch's own switched local project. If it says
`This is the develop local Supabase`, stop. These commands can tear down
the shared `avandar` stack for every unswitched worktree.

Restarting the shared stack afterwards is not guaranteed to work. Docker can
hold the host port a torn-down container released, and `supabase start` then
fails with `port is already allocated` while nothing on the host is listening
on it. The only remedy at that point is restarting Docker, which takes every
other local Supabase project down as well.

## What a switch does

- It sets up a new local Supabase stack and connects the current branch to
  it instead of the shared stack. Each switched worktree gets its own Docker
  project and ports.
- With no project id, the command kebab-cases the current branch: lowercase
  it, replace each run of characters outside `a-z`, `0-9`, and `_` with `-`,
  collapse repeated hyphens, and trim leading and trailing hyphens. For
  example, `feat/analytics-p2` becomes `feat-analytics-p2`.
- A branch may have only one switch. Asking for a different id offers to
  start the existing one instead. Restore first if you need a new id.
- It seeds the new instance once it is up, so the branch starts with the
  usual seed users and workspace. Pass `--no-seed` to leave it empty. A
  failed seed leaves the switch in place and prints the `pnpm db:seed` retry,
  since the instance itself is running and correct.
- It moves this worktree's Vite dev-server port, pinning `AVA_VITE_DEV_PORT`
  in `.env.development` and repointing `VITE_APP_URL` at it, so `pnpm dev`
  can run here and in another worktree at the same time. A restore puts both
  back.
- It changes no tracked file. Leave it in place when you finish: nothing
  needs restoring before a commit or merge.

Run `ava supabase status` to see whether the current worktree is on the
shared stack or on a switched project, along with its ports, keys, endpoints,
and whether the development environment files still match the running stack.
Pass `--branch <name>` to ask about another worktree's branch.

## If `ava` is not on `PATH`

`ava` is built from this repo, not installed separately. Run
`pnpm build:ava-cli`, which builds `apps/ava-cli` and symlinks it next to
`pnpm`. Do not fall back to the shared stack because the binary is missing,
and do not fake a switch by hand: never change the project id or ports in
`supabase/config.toml` (git hooks reject it), and never edit the
`ava supabase switch` block in `.env.development`.

## Migrations

Always run `pnpm db:reset` immediately before `pnpm db:new-migration`, so the
diff is taken against a database built only from this branch's migrations.

`supabase db diff` compares the live database this worktree is using against
`supabase/schemas/`. Objects from another project therefore look like
something the declarative schema no longer wants, and the generated migration
silently includes a `drop` for them. Committing that migration deletes
another branch's work, or production's, when it runs.

A generated migration that drops anything you did not touch is this bug until
proven otherwise: reset, regenerate, and compare before trusting it.
