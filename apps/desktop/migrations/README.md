# Desktop SQLite schema

`00000000000000_baseline.gen.sql` creates the desktop app's local SQLite
database. It is generated from the declarative Postgres schema in
`supabase/schemas/`, so it holds each mirrored table as Postgres ends up with
it, not the history of how it got there. Never edit it by hand.

## Until the first desktop release

The baseline is regenerated in place. The two timestamped crosswalk files
remain in filename order after it. The loader recognizes only the matching
composite membership-index transition already included in a fresh baseline;
unrelated migration errors still fail startup.

The old desktop app keeps its frozen 34-table `SYNCABLE_TABLES` snapshot and
baseline until `apps/desktop/main` is removed. Every other schema table is
excluded automatically. Do not add new table names to this list.

New-core tables come from discovered client contracts in
`shared/sync/catalog.gen.json`. `generateTables` produces their isolated DDL;
that output does not belong in this legacy migrations directory.

After a schema change:

1. Add the normal model, parsers and client. Run `pnpm sync:generate` to
   discover the new contract. The legacy table selection stays frozen.
2. Run `pnpm desktop:sqlite:gen-migrations`.
3. Commit the regenerated file.
4. Delete your local `metadata.sqlite`. The runner records migrations by file
   name, so an existing database does not pick up a rewritten baseline.

`pnpm desktop:sqlite:check-migrations` exits non-zero when the committed file
differs from what the schema generates.

## From the first desktop release

Installed databases then hold user data, so the baseline freezes and every
later schema change needs its own migration file beside it. Build that
conversion, and stop regenerating the baseline, before the first release.

## What the baseline keeps

| Postgres | SQLite |
| --- | --- |
| Mirrored `public` tables | Created |
| Primary keys, unique constraints | Primary key, named unique index |
| B-tree, partial, and expression indexes | Kept |
| Enum and array columns | `TEXT`. Arrays are stored as JSON |
| Generated columns | Kept, except `tsvector` columns |
| Literal defaults, `now()` | Kept, `CURRENT_TIMESTAMP` |
| Other function defaults | Dropped. Synced rows carry their values |
| Foreign keys, checks | Dropped. Rows arrive already validated |
| GIN and other non-B-tree indexes | Dropped |
| Functions, triggers, policies, grants | Dropped |

The generator stops with an error on a column type, default, constraint, or
`ALTER TABLE` it has no rule for. Add the rule in
`apps/desktop/scripts/gen-sqlite-migrations/makeBaselineSql/`, with a test.
