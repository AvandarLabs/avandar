# Rename dashboards to data pages

Code, the database, server functions and published files say "data page".
Nobody loses anything, and people see no difference. The release and the way
back are in the
[runbook](../architecture/data-pages-rename-runbook.md).

## The rule

| Where the word stands | Old | New |
| --- | --- | --- |
| A variable, type or component | `dashboard`, `Dashboard` | `dataPage`, `DataPage` |
| A stored value or a database name | `dashboard`, `dashboards` | `data_page`, `data_pages` |
| A folder in storage or a server function | `dashboards/` | `data-pages/` |
| A sentence in a comment | dashboard | data page |

The words on screen, the app's `/dashboards` addresses, the chat tool
`add_dashboard_block` with its argument `dashboard`, and the names
`max_dashboards_allowed` and `<dashboard_card>`, `<dashboard_maps>` keep the
old word. Each is changed by later work.
[The rename reference](../specs/2026-12-25-data-pages-rename-reference.md) has
the full rules.

## Reviewing the first commit by running the script

`scripts/rename-dashboards-to-data-pages/` does the mechanical part. The
commits `b19308247`, `0a25c1234` and `6bfdb9cb3` write it. The commit
`d6c680fe7` is only its output, about 1,210 files. So review the script, not the
output, and check that the output is what the script writes.

The pull request is squash merged, so after the merge these commits are only in
the pull request: fetch its head (`git fetch origin pull/<number>/head`)
first. In a new worktree at `6bfdb9cb3`:

```bash
pnpm install
node scripts/rename-dashboards-to-data-pages/main.ts
git add -A
git diff --cached --stat d6c680fe7   # prints nothing
```

Later commits change the script. The current script, run on `6bfdb9cb3`,
differs from `d6c680fe7` in exactly these places, which are intended:

| What people see | Files that differ |
| --- | --- |
| The plain text of a link to a page stays `[dashboard]` | `RichTextDocument.ts`, `GadgetNodes.test.ts`, `RichTextComposer.gadgets.test.tsx`, `docs/architecture/gadgets.md` |
| A downloaded PDF keeps the name `dashboard.pdf` when the page has none | `ExportPdfModal.tsx` |
| A downloaded QR code keeps the name `dashboard-qr-<time>.png` | `ShareUrlQrModal.tsx` |

Those are the script's narrow exceptions for words people see, next to text
that Lingui translates and the app's addresses. It also leaves alone applied
migrations and their tests, the desktop migrations, the video producer, agent
skills, most documents, generated files, and the few files that name the old
word on purpose (`main.ts` lists them). Running it again changes nothing, so a
branch from before the rename merges `develop` and runs it.

## What was done by hand

These are the places the script cannot tell apart.

| What | Where | Why |
| --- | --- | --- |
| The page on screen is described to the chat under `dataPage` | `buildAgentPageContextBlock.ts`, `createAgentPageContext.ts`, `getAvaPageMetadataFromDataPage.test.ts` | A quoted name looks like a stored value, but this one is a variable's name |
| Permissions are read as `appRoles.data_pages` | `DataPageEditorView.tsx` | The property is the stored role name |
| The server function is `data-pages` | `DataPagesRoutes.ts`, its types and test, `supabase/config.toml` | An address takes a hyphen |
| `ava user delete` prints "data page" and "data pages" | `UserDeletionText.ts` and its test | A sentence written as values |
| Both table names are listed, the old one as deprecated | `apps/desktop/sync/syncable-tables.ts` | Older migrations are still read, and they use the old name |
| Browser test helpers | `workspaceAppRouteExpectations.ts`, `createReleasableApiServer.ts` and its test | One key is code, one path is the table |
| Texts that a test compares with a stored value or a file path | `DataPageClient.fullDelete.test.ts`, `ChatViewEvent.test.ts`, `translateWithLlm.cli.test.ts`, `gadgets_search.test.sql` | They look like sentences |
| Object keys in test fixtures | `mapPublication.fixtures.ts`, `dataAgentTurnHelpers.offlineUnavailableMapChip.test.ts` | They look like stored values |
| Error labels and a few comments | `publishDataPage.ts`, `unpublishDataPage.ts` and others | The script wrote a name where a sentence belongs |
| The runner script's new name | `supabase/migration-upgrade-tests/README.md` | The script leaves that folder alone |
| Imports and names that point at the renamed product files | `apps/ava-video-producer/` | It draws the product's components. Its own names stay |
| Browser database versions 12 and 13 | `src/db/dexie/dexieVersions/` | A browser table's key cannot be renamed, and older versions keep the old key |

Generated again, not edited: the translation catalogs, the route tree, the
database types and the desktop SQLite migration.

## Why the obvious solutions do not work

| Idea | What happens |
| --- | --- |
| Find and replace | `dashboard` is a variable, a stored value, a sentence in a comment, an address and a word on the screen. Each needs a different answer: `dataPage`, `data_page`, `data page`, or nothing |
| Generate the migration | The generator drops `dashboards` and creates an empty `data_pages` |
| Trust Postgres to find a missed name | It checks a function's body only when a line runs. `function_bodies.test.sql` looks at every line |
| Rename the key of a browser table | IndexedDB cannot. The table is deleted in one version and created in the next. Its rows are downloads |
| Let the script rename the old browser versions too | A browser on version 9 would then have no path to 13. The old versions keep the old key |
| Go back with `git revert` and the previous deployment | A browser that opened the new version has database version 13, which the old code cannot open. Going back needs a new build with two more versions |
| Check a public file by reading its first 16 bytes | For a smaller file the local Storage server promises 16 bytes, sends fewer, and the reader waits forever. One byte works |

## The migration's parts

`supabase/migrations/20261230023716_rename_dashboards_to_data_pages.sql` is
written by hand and renames in place, in one transaction, so rows, ids, owners
and privileges stay. In order:

1. **Guards.** A 3 second `lock_timeout`, and `pg_trgm` loaded for a function
   that sets one of its parameters.
2. **Types and values.** Renaming an enum value changes every row that holds it.
3. **The table, a column, constraints and triggers,** renamed.
4. **Indexes,** dropped and created: SQLite has no `alter index`, and the
   desktop migration is generated from this file.
5. **Functions.** Those whose parameters keep their names are renamed first and
   then replaced, so grants, triggers and rules stay attached. The rest are
   created under the new name and the old ones dropped.
6. **Access rules** of the table and of storage. `data-pages/` opens by the
   rules `dashboards/` had, and the old folder is for the server only.
7. **Reports and events.** Two columns of `analytics.activation`, and the event
   names the usage-events insert rule accepts.
8. **Saved values.** Comment mentions and their history, invited roles,
   tutorial progress and usage events. The triggers that record an edit are
   off, so nothing looks edited.

`data_pages_rename.reverse.sql` in `supabase/migration-upgrade-tests/` is the
same in the other direction. `pnpm test:db` runs way back, rename, way back and
rename again, and compares the rows. `function_bodies.test.sql` checks every
line of every function and searches it for the old name. Replays of older
migrations that needed the old table are removed.

## Outside the database

- **Published files.** `ava data-pages copy-files` copies what each published
  page points to into `data-pages/`, compares it, and opens public files as a
  visitor. It runs the day before and again after the database change.
- **Storage rules** that must survive a local reset are in
  `supabase/storage/published_buckets.sql`.
- **Browsers.** `shared/models/DataPage/oldNames/` reads names stored before the
  rename. The reply cache and the query cache have new names, so no old reply
  is served. For this release only, the new service worker takes over at once
  (`skipWaiting` in `vite.config.ts`), because the version before cannot work
  with the renamed database.
- **The way back** is the reverse SQL plus `way-back.patch`, which gives the
  old code two more browser database versions and lets it read what the new
  version stored.

## What was rehearsed

On the local stack, with a public page with a chart and a map, a page for the
workspace only, and a public page in the oldest storage form:

| Step | Result |
| --- | --- |
| `pnpm db:reset` | 40 s |
| Way-back SQL, back to the day before | 0.1 to 0.2 s |
| The rename migration, on a tiny local database | 0.08 to 0.32 s |
| Each `copy-files` run | 0.3 to 0.6 s |
| A page unpublished and a file lost between the two copies | The command named the file and exited with 1. With the file back it exited with 0 and removed the unpublished page's copies |
| Every page opened as a visitor and as a member | They load. An address with `/public/dashboards/` works, and old file addresses answer 400 |
| Back and forward a second time | Saved values are the same as before |
| Clean-up | The old folder is empty in both buckets, and the pages open |
| The runbook's way-back commands on a squashed copy of the branch | Apply without conflicts |
| Browser specs that touch the renamed parts, one at a time | 17 of 18 pass. `agent-chat-mentions` fails the same way without this change |

The times say nothing about production. Time the interruption on staging.

The way back was also checked in code and in the database, on a tree with the
rename reverted and `way-back.patch` applied:

| Check | Result |
| --- | --- |
| `tsc -b --force`, the video producer's types and `deno check` | Exit 0 |
| `vitest run src/db src/components/ChatPanel shared` | 3,729 pass |
| `vitest run src/views/IndividualManagerApp apps/desktop/sync` | 161 pass |
| `vitest run src/clients src/models` | 1,559 pass |
| The desktop migrations | Generate |
| 137 of the old code's 138 pgTAP files (all but the background job concurrency test) and its 9 upgrade replays, against the restored database | Pass |

## Rebuilding before the merge

The branch can wait a while. On the day:

1. Merge `develop`. Run the script and read `git diff`: new lines come from
   other branches.
2. Assemble the migration and the way-back SQL again. Both were put together
   from `supabase/schemas` by a script that lives outside the repository. A
   rebuild from the schema files does not carry everything. Keep these hand
   additions:

   | Addition | File | Guard |
   | --- | --- | --- |
   | `data_page.unpublished` in the accepted events, filed as `engagement` | The migration | `analytics_event_insert_policy.test.sql`, `analytics_event_category.test.sql` |
   | A `delete` from `user_nux_progress` that removes the tutorial row added by a website from the other side of the rename | One in the migration, one in `data_pages_rename.reverse.sql` | The replay rows at the end of `data_pages_rename.assertions.sql` and `.restored.sql` |

3. Give the migration a time later than every other migration. Run
   `pnpm desktop:sqlite:gen-migrations`, and change the file's name in the
   runbook.
4. Run the three type checks, the unit suites and `pnpm test:db`. `supabase db
   diff` must be empty, and `main.ts --check` must report 0 files. Check that
   `way-back.patch` still applies.

Merging deploys staging at once, and the change is a breaking release with a
short interruption. It is squash merged, released alone, and only with the
runbook, after the release with the update screen has been live for 14 days.
