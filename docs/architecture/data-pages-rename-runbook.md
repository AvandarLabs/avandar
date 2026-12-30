# Renaming dashboards to data pages: runbook

How to release the version that renames dashboards to data pages in the
database, the server and storage. People see no difference afterwards.

**Only the owner runs the production steps.** The database change and the
website are released minutes apart, and the version before cannot work with the
database after. Avandar is therefore away for about 5 to 10 minutes.

`<ref>` is the Supabase project's reference, from its dashboard address. Every
`ava data-pages` command runs from the top of one checkout that has the rename.
The list of files that were missing before the change is kept in that
checkout's `.temp/data-pages-copy-files/` folder.

## What protects the data

| Danger | Protection |
| --- | --- |
| The migration fails halfway | It is one file and one transaction. It is applied completely or not at all |
| A busy table blocks everyone | It gives up after 3 seconds and changes nothing. Run the job again |
| A published file is missing after the change | The website goes live only after every file was compared, and every public one opened as a visitor |
| Something turns out wrong later | The old files stay for a week, and going back is written and tested |

## Before the release

| # | When | Do | You should see |
| --- | --- | --- | --- |
| 1 | 14 days before or earlier | Release the version with the update screen | Open tabs learn to wait |
| 2 | Before | Merge or close every branch from before the rename. A branch that stays open runs `node scripts/rename-dashboards-to-data-pages/main.ts` after merging `develop` | |
| 3 | Before | List reports, saved queries and scripts outside this repository that use `dashboards`, `dashboard_id`, `max_shareable_dashboards_allowed`, the `analytics.activation` columns `first_dashboard_published_at` and `days_to_first_dashboard_published`, or the `dashboard.*` event names (now `data_page.*`). Change them after the release | Your own list |
| 4 | Before | Vercel: open the project, **Settings > Environments > Production**, section **Branch Tracking**. Find **Auto-assign Custom Production Domains** | The setting exists. Without it the website cannot be held back |
| 5 | Before the pull request merges into `develop` | Rehearse on staging with `--env staging`: block A before the merge, because merging deploys staging at once, and block C after the staging job. Time the interruption. Open pages shared inside a workspace while signed in | The same results |
| 6 | The day before | Build the command, look, then copy (block A) | The first command ends with `Nothing was changed.`, the second with `Everything is in place.` |
| 7 | The day before | Read the lines `Missing before the change`. Each is a page that is broken today: publish it again or unpublish it if you like | They do not stop the release |
| 8 | The day before | Send the notice below | |

The command reads `VITE_SUPABASE_API_URL`, `VITE_SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` from `.env.production` in the checkout.

```bash
# A: the day before, and again just before merging. The first ava command only
# looks. build:ava-cli points the `ava` of the whole computer at this checkout:
# build it again from your usual checkout when the release is done.
pnpm install
pnpm build:ava-cli
ava data-pages copy-files --env production --dry-run
ava data-pages copy-files --env production
```

Nobody but the server can open the copies yet.

**The notice**, in plain words:

> Avandar will be away for about 10 minutes on <day> at <time>.
> Please save your open dashboards before then. Changes that are not saved at
> that moment are lost.
> You do not have to do anything afterwards. An open tab says "Avandar is being
> updated" and continues by itself. If you see an error instead, reload the page.

## The release

Choose a quiet hour. Nobody should be publishing.

| # | Do | You should see |
| --- | --- | --- |
| 1 | Supabase: **Database > Backups**. Then take your own copy (block B) | A backup from last night, and two files with content |
| 2 | Run block A once more, from the same checkout | `Everything is in place.` |
| 3 | Vercel: open the project, **Settings > Environments > Production**, section **Branch Tracking**. Turn **Auto-assign Custom Production Domains** off and save | The setting shows as off |
| 4 | Merge the release into `main` | GitHub Actions starts "CI/CD for Production". About 15 minutes of tests |
| 5 | Wait for the job that runs `supabase db push` and `supabase functions deploy`. **The interruption starts when it reaches the database** | The job is green |
| 6 | Copy again (block C) | `Everything is in place.` and exit code 0 |
| 7 | **Only if step 6 ended with 0.** Vercel: **Deployments**, the newest one, labelled **Staged**, menu **...**, **Promote**, then **Promote** in the dialog. **This makes the new version public** | The deployment is current. **The interruption ends** |
| 8 | Open Avandar and one public page in a private window | Both work |
| 9 | Vercel: turn **Auto-assign Custom Production Domains** on again and save | The setting shows as on |
| 10 | Delete the old server function (block D). **This cannot be undone,** but going back deploys it again | `Deleted Function` |

```bash
# B: your own copy of the database. Reads only. Keep it outside the repository.
mkdir -p ~/avandar-backup
supabase link --project-ref <ref>
supabase db dump --linked -f ~/avandar-backup/schema.sql
supabase db dump --linked --data-only --use-copy -f ~/avandar-backup/data.sql
ls -lh ~/avandar-backup
```

```bash
# C: right after the database change
ava data-pages copy-files --env production; echo "exit code $?"
```

```bash
# D: after the new version is public
supabase functions delete dashboards --project-ref <ref>
```

## What the copy command prints

It ends with `Everything is in place.` or `Nothing was changed.` and exit code
0, or with exit code 1. Each problem has a `Next:` line that says what to do.
It can be run again as often as needed: it continues from what is stored.
**Do not go back at the first problem.** Fix the named cause and run it again.

| Line | What it means | What to do |
| --- | --- | --- |
| `Could not ...` | A call failed: listing, reading the pages, copying, deleting, downloading, or checking as a visitor | Fix the cause the line names and run it again. For the visitor check, look at the connection and `VITE_SUPABASE_ANON_KEY` |
| `Could not read every published page: read N of M` | It read N of the M pages, and stopped before it changed anything | Check that the Data API setting **Max rows** is at least 1000. If it is, a page was added or deleted during the read: run it again |
| `Outdated copies kept for now: N` | Some file is not copied and compared yet, so none of the N copies that no page uses was deleted | Solve the other lines and run it again |
| `Missing before the change, so it does not count:` | The file was already missing on the day before | Nothing |
| `Missing:` | A file that a published page needs is in neither folder | See "A file is reported missing" |
| `Copied, but not the same:` | A copy differs from its original | Run it again. If it stays during the release, stop and go back |
| `A visitor cannot open` or `A visitor can open` | A file is not there, or the access rules are wrong | Check, then run it again. If it stays during the release, stop and go back |
| `Not the same in` | Going back or cleaning up found two copies that differ | Follow the `Next:` line |
| `Storage did not delete` | A file stayed | Run it again. If it stays, delete it in the storage view |

While you are already going back, there is nothing else to go back to: follow
the `Next:` lines and run the same step again.

### A file is reported missing

Run the command again first. If the line stays, there are two causes.

**It was never published.** A chart or map was added to the page after it was
last published, so the page's content names a file that publishing never made.
Add the text after `Missing: ` to the list of files missing before the change,
then run the command again:

```bash
printf '\n%s' '<bucket>/<page id>/revisions/<revision>/datasets/<dataset id>.parquet' \
  >> .temp/data-pages-copy-files/production-missing-before-copy.txt
```

A run of block A writes this file anew, so add lines after your last run of
it. The clean-up reads the same file. When going back, the file is
`production-missing-before-reverse.txt`.

**It was published and is gone.** Put your copy back (below). Without a copy,
during the release, go back, so that the page can be published again. Going
back does not bring the file back.

While going back, a file that was already missing at step 1 does not count.
For one that went missing since, put your copy back. Without a copy, add the
line to the going-back list, run step 4 again, and publish that page again
after step 5.

### Putting a file back by hand

Put it at the path the line names, below `data-pages/` (below `dashboards/`
after going back). Keep its content type: the command compares content only,
and the app can refuse a dataset file that is stored as another type.

```bash
supabase link --project-ref <ref>
supabase storage cp <your copy> \
  "ss:///<bucket>/data-pages/<rest of the path>" \
  --content-type application/vnd.apache.parquet --linked --experimental
```

A map file (`maps/<map id>.json`) has the type `application/json`.

## When something is not as described

| What you see | What it means | What to do |
| --- | --- | --- |
| The job fails with `canceling statement due to lock timeout` | A table was busy. Nothing changed, and Avandar still works | Run the failed job again |
| The workflow fails before or at `supabase db push` with another message | Nothing changed, and Avandar still works | Do not promote. Leave **Auto-assign Custom Production Domains** off until the database change has succeeded and you have promoted, or `main` has been reverted. After the fix is merged, continue at step 5 |
| `supabase db push` worked and `functions deploy` failed | The database has the new names | Run the job again: the migration is skipped, the functions are deployed |
| Block C ends with exit code 1 | See "What the copy command prints" | Do not promote until it ends with 0 |
| A person sees an error after the website is promoted | Their browser still has the old version | They reload the page once |

Restoring the backup is the last resort: **Database > Backups**, last night's
backup. **Everything saved since then is lost.** Backups do not contain files.
The restored database has the old names and no record of the rename, so also
go back in code (below). Otherwise the next push applies the rename again.

## Afterwards

| # | When | Do | You should see |
| --- | --- | --- | --- |
| 1 | A day later | Supabase: **SQL Editor**, paste `scripts/rename-dashboards-to-data-pages/old-names-check.sql`, **Run**. It reads only | Five rows with 0 |
| 2 | Only if a row is not 0 | Run block E. Then paste `old-names-update.sql` from the same folder into the SQL editor and run it. **It changes and deletes rows** | The check gives 0 everywhere |
| 3 | With the next release | Remove `skipWaiting` from `vite.config.ts` | New versions wait for the update message again |
| 4 | A week later | Look, then delete the old files (block F) | `Everything is in place.` |
| 5 | After that | One small pull request: remove `OLD_SNAPSHOT_FOLDER` and its use, `old_snapshot_folder.test.sql`, the copy command, the script's folder, and this file's row in `AGENTS.md`. Move this file to `docs/archive/` | |

A tab with the old app can still save old names after the change. The update
in step 2 renames them in comments, comment history, invites, tutorial
progress and usage events. It also rebuilds `comment_gadget_refs` from the
comments. Where such a tab started a second tutorial row, its steps move to
the row that is kept, and the second row is deleted. A tutorial restarted in
such a tab does not clear the steps that are kept.

```bash
# E: a copy of the five tables before the update. Reads only.
# <database url>: Supabase, Connect, Session pooler.
# pg_dump has to be version 15 or later. This is Homebrew's libpq on macOS.
PG_DUMP=/opt/homebrew/opt/libpq/bin/pg_dump
"${PG_DUMP}" --version
mkdir -p ~/avandar-backup
"${PG_DUMP}" "<database url>" --data-only --format=custom \
  -t public.comments -t public.comment_revisions -t public.workspace_invites \
  -t public.user_nux_progress -t public.usage_analytics_events \
  -f ~/avandar-backup/before-old-names-update.dump
ls -lh ~/avandar-backup/before-old-names-update.dump
```

**Do not run the update if `pg_dump` printed an error, or the file is missing
or empty.** To take rows back from that copy, write one table of it out as
readable SQL, and copy back only the rows you need. This changes nothing in
any database. Never restore a whole table over the live one: rows saved since
then would be lost.

```bash
/opt/homebrew/opt/libpq/bin/pg_restore --table=workspace_invites \
  -f ~/avandar-backup/rows.sql ~/avandar-backup/before-old-names-update.dump
```

```bash
# F: a week later, in the checkout with the rename. The first ava command
# only looks.
pnpm build:ava-cli
ava data-pages copy-files --env production --clean-up --dry-run
ava data-pages copy-files --env production --clean-up
```

**The second command deletes the old files for good and asks no
confirmation.** Run it only after the first one ended with `Nothing was
changed.`.

## Going back

Before the clean-up it is quick. After it, the first step has to copy every
file again. It stops being possible once a later migration changes a function
or a table that the way back restores: from then on, fix forward.

Keep the checkout with the rename as it is: it has the command and its lists.
Make the branch below in a second checkout. The revert removes this runbook
there, so read it from the first one.

**From now on, release nothing from `develop` to `main` until `develop` is
reverted too, or until you have gone forward again.** `develop` still has the
rename.

```bash
# The one commit that the rename was merged as, not the release's merge commit
RENAME=<commit on main>
MIGRATION=supabase/migrations/<timestamp>_rename_dashboards_to_data_pages.sql
git fetch origin && git switch -c fix/restore-dashboard-names origin/main
git revert --no-commit "${RENAME}"
# The database has applied this file, so it has to stay
git checkout "${RENAME}" -- "${MIGRATION}" vite.config.ts
git show "${RENAME}:supabase/migration-upgrade-tests/data_pages_rename.reverse.sql" \
  > "supabase/migrations/$(date -u +%Y%m%d%H%M%S)_restore_dashboard_names.sql"
# Browsers that already opened the new version
git show "${RENAME}:scripts/rename-dashboards-to-data-pages/way-back.patch" \
  | git apply --3way
```

**If `git apply` prints an error or a conflict, stop and do not commit.**
`Falling back to direct application...` is not an error. Then:

```bash
# Read this one: see below
git diff HEAD -- vite.config.ts
pnpm install
pnpm desktop:sqlite:gen-migrations && pnpm type-check && pnpm lint
git add -A && git commit -m "fix: restore the dashboard names"
```

`MIGRATION` is
`supabase/migrations/20261230023716_rename_dashboards_to_data_pages.sql`,
unless the file got a later time before it was merged.

The `vite.config.ts` command above takes the whole file from the rename commit,
so later changes to it are dropped. The diff should show a new name for the
database reply cache, and `skipWaiting` if it was removed since. Put anything
else back by hand before you commit.

If the revert reports conflicts, later work already uses the new names. Fixing
forward is then the better choice.

| # | Do | You should see |
| --- | --- | --- |
| 1 | In the checkout **with** the rename: `pnpm build:ava-cli`, then `ava data-pages copy-files --env production --reverse` | `Everything is in place.` |
| 2 | Vercel: turn **Auto-assign Custom Production Domains** off, as above | The setting shows as off |
| 3 | Merge `fix/restore-dashboard-names` into `main` and wait for the job. **The interruption starts** | The job is green |
| 4 | Step 1 again | `Everything is in place.` |
| 5 | **Only if step 4 ended with `Everything is in place.`** Otherwise follow its `Next:` lines and run step 4 again. Vercel: promote the new **Staged** deployment. Not an older one: only this build can read what the new version left in browsers. **This makes it public** | **The interruption ends** |
| 6 | Turn the setting on again | The setting shows as on |
| 7 | `supabase functions delete data-pages --project-ref <ref>`. **This cannot be undone** | `Deleted Function` |

If the workflow fails at step 3, do not promote. Leave **Auto-assign Custom
Production Domains** off until the database change has succeeded and you have
promoted, or the merge of `fix/restore-dashboard-names` has been reverted on
`main`. After the fix is merged, continue at step 3.

The job applies the new file in one transaction. If you ever run it by hand,
use `psql --single-transaction -v ON_ERROR_STOP=1`.

### Names saved after going back

A tab that still has the renamed version can save new names after you went
back, and nothing checks for them. To look, paste this into the SQL editor. It
reads only.

```sql
begin transaction read only;

select 'comments' as place, count(*) as new_rows
from public.comments where body::text like '%"gadgetType": "data_page%'
union all
select 'comment_revisions', count(*)
from public.comment_revisions where body::text like '%"gadgetType": "data_page%'
union all
select 'workspace_invites', count(*)
from public.workspace_invites where role_overrides::text like '%"app": "data_pages"%'
union all
select 'user_nux_progress', count(*)
from public.user_nux_progress
where tutorial_key = 'first_data_page'
  or completed_milestones && array['build_data_page', 'share_data_page']
union all
select 'usage_analytics_events', count(*)
from public.usage_analytics_events
where event_name like 'data_page.%'
  or payload ? 'dataPageId'
  or concat_ws(
    ' ',
    payload ->> 'milestoneKey',
    payload ->> 'outcome',
    payload ->> 'pageApp',
    payload ->> 'resourceType',
    payload ->> 'startedAtMilestone',
    payload ->> 'surface'
  ) like '%data_page%'
order by place;

rollback;
```

### Copies left in `data-pages/`

The old code clears only `dashboards/`. When a workspace or a page is deleted,
or a page is unpublished, after you went back, its copies under `data-pages/`
stay. Nobody but the server can read them. If you go forward again,
`copy-files` removes the copies that no published page points to.

If you decide never to go forward, delete the `data-pages/` folder in both
buckets, `published` and `published-private` (Supabase: **Storage**, the
bucket, the folder, delete). Do it only after step 4 ended with `Everything is
in place.`. **This cannot be undone.**

## Going forward again

The first rename stays recorded as applied, so `supabase db push` does not run
it a second time. Make a branch from `main` and revert the restore commit
there. Its migration file has to stay, because the database has applied it.

```bash
# The commit that restored the dashboard names, not a merge commit
RESTORE=<commit on main>
git fetch origin && git switch -c fix/rename-to-data-pages-again origin/main
git revert --no-commit "${RESTORE}"
git checkout "${RESTORE}" -- 'supabase/migrations/*_restore_dashboard_names.sql'
```

This compiles, but it is the first rename again plus that file. **It cannot be
released yet:** browsers have opened database versions 14 and 15, which it does
not have. Do not copy the restore commit's browser database files over it. They
are written for the old names and do not type check against the new ones.

Before this can be released it needs all of these:

| What | Value |
| --- | --- |
| A new migration file with the same rename | A time later than every other migration. Then run `pnpm desktop:sqlite:gen-migrations` |
| Browser database versions | Add 14 and 15 as the restore commit has them (`git show "${RESTORE}:src/db/dexie/dexieVersions/publicDatasetRekeyVersions.ts"`), typed like versions 9 to 11. Then 16 and 17, which key the public snapshot cache by `dataPageId` again |
| `CACHE_SCHEMA_VERSION` in `queryPersister.ts` | Higher than `v14` |
| The database reply cache name in `vite.config.ts` | Higher than `supabase-rest-v3` |
| `skipWaiting: true` in `vite.config.ts` | Present: the version that went back cannot work with the renamed database |
| A new way back | `way-back.patch` and the way-back SQL, rebuilt and tested against the new attempt, with browser database versions 18 and 19. The current patch does not apply to the new tree. Update the file names under "Going back" |

Then release it with this runbook from the top.

**Never release the first rename build again.** Its browser database version is
older than the one the way back leaves behind, so it cannot open it.
