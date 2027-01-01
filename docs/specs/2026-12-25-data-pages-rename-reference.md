# Pages: rename reference

Part of the [product spec](2026-12-25-data-pages-design.md). It covers two milestones:

- **M04** renames code, database, edge functions and published files to **data page**, in one release with a short interruption. People see no difference.
- **M22** changes what people read from "Dashboards" to **"Pages"**, with the address inside the app and the assistant's wording.

Names were read from `develop` at `965b25c7b`. The plan for M04 checks them again, because `develop` moves.

## The rule

`dashboard` becomes `data_page` and `dashboards` becomes `data_pages`, in each language's own case: `DataPage`, `dataPageId`, `data-pages`. The tables below list what does not follow from the rule or is easy to miss.

**Not renamed:**

| Stays | Reason |
| --- | --- |
| `AvaPage` and the Puck blocks | Deleted in M26 |
| `AgentPageContext`, `ChatPageContext`, `<current_page>` | "Page" there means the screen a person is on |
| Migrations already applied | Never edited |
| `/public/dashboards/...` | Printed on QR codes. Kept for good |
| `/<workspace>/dashboards/...` | Copied links. The address until M22, a permanent redirect after it |
| `/d/<slug>` | Never said "dashboard" |

## Names

### Database (M04)

| Old | New |
| --- | --- |
| Table `dashboards` | `data_pages`. No column changes |
| Types `dashboard_visibility`, `dashboard_snapshot_transition_kind` | `data_page_visibility`, `data_page_snapshot_transition_kind` |
| `app_type` value `dashboards` | `data_pages` |
| `resource_type` value `dashboard` | `data_page` |
| `gadget_type` values `dashboard`, `dashboard_tile` | `data_page`, `data_page_tile` |
| `subscriptions.max_shareable_dashboards_allowed` | `max_shareable_data_pages_allowed`, renamed in place |
| `subscriptions.max_dashboards_allowed` | Unchanged until M22 drops it |
| Error hint `shareable_dashboard_limit` | `shareable_data_page_limit` |
| `private_dashboard_count`, from `rpc_workspaces__private_resource_counts` | `private_data_page_count` |
| `analytics.activation` columns `first_dashboard_published_at`, `days_to_first_dashboard_published` | `first_data_page_published_at`, `days_to_first_data_page_published` |

| Functions, old | New |
| --- | --- |
| `private.dashboards__snapshot_state_is_unchanged`, `private.dashboards__snapshot_claim_is_valid`, `private.dashboards__snapshot_settlement_is_valid`, `private.dashboards__snapshot_progress_is_valid` | `private.data_pages__snapshot_*`, same endings |
| `private.dashboards__validate_snapshot_transition_update` | `private.data_pages__validate_snapshot_transition_update` |
| `private.dashboards__enforce_publish_publicly` | `private.data_pages__enforce_publish_publicly` |
| `private.dashboards__assert_shareable_within_limit`, `private.dashboards__enforce_shareable_limit` | `private.data_pages__*`, same endings |
| `public.dashboards__prevent_workspace_id_change`, `public.dashboards__log_deleted_analytics_event` | `public.data_pages__*`, same endings |
| `public.util__auth_user_may_select_dashboard` | `public.util__auth_user_may_select_data_page` |
| `public.util__storage_object_dashboard_id` | `public.util__storage_object_data_page_id` |
| `private.util__auth_user_can_write_dashboard_snapshot_object`, `private.util__auth_user_can_delete_dashboard_snapshot_object` | `private.util__auth_user_can_write_data_page_snapshot_object`, `private.util__auth_user_can_delete_data_page_snapshot_object` |
| `public.util__dashboard_counts_as_shareable`, `public.util__workspace_max_shareable_dashboards` | `public.util__data_page_counts_as_shareable`, `public.util__workspace_max_shareable_data_pages` |

About 17 more functions keep their name and mention dashboards inside. In total 31 bodies change, about 1,700 lines.

| Other objects, old | New |
| --- | --- |
| Five triggers `tr__dashboards__*` | `tr__data_pages__*` |
| Trigger `tr_dashboards__set_updated_at` | `tr__data_pages__set_updated_at`, with the double underscore our SQL rules ask for |
| Indexes `idx_dashboards__slug`, `idx_dashboards__workspace_owner` | `idx_data_pages__*` |
| Unique indexes `dashboards__slug_unique_when_public`, `dashboards__slug_unique_per_workspace_when_internal` | `data_pages__slug_*` |
| Checks `dashboards__settled_snapshot_consistent`, `dashboards__snapshot_transition_consistent` | `data_pages__*` |
| Primary key and foreign keys named by the database, `dashboards_*` | `data_pages_*` |
| Five policies on the table, and the read policies in `99.storage.sql` | The same sentence with "data pages" |
| Schema files `00.enum.dashboard_*`, `10.dashboards`, `17.rls.dashboards`, `18.entitlements.dashboards` | The same number, new name |

`data_pages__publish_settings` from M01 already has its final name. Its link to the main table follows the rename.

### Server and storage (M04)

| Old | New |
| --- | --- |
| Edge function `dashboards` | `data-pages`. The owner deletes the old one by hand, because deploying does not |
| Limit check `can_publish_shareable_dashboard` | `can_publish_shareable_data_page` |
| Chat request and reply fields `app: "dashboards"`, `dashboardId`, `priorDashboardBlockKind`, `dashboardBlock` | `app: "data_pages"`, `dataPageId`, `priorDataPageBlockKind`, `dataPageBlock` |
| Folder `dashboards/<id>/...` in `published` and `published-private` | `data-pages/<id>/...`. The buckets keep their names |
| Usage events `dashboard.*` | `data_page.*`, with `dataPageId` in the details and `data_page_block` as the surface |

`dashboard.unpublished` is sent today but is not on the list of accepted events, so it is probably never stored. The new list includes `data_page.unpublished`.

### Client code (M04, except where noted)

| Old | New |
| --- | --- |
| `shared/models/Dashboard`, `src/models/Dashboard` | `shared/models/DataPage`, `src/models/DataPage` |
| `src/clients/dashboards`, `DashboardClient` | `src/clients/dataPages`, `DataPageClient` |
| `src/views/DashboardApp` | `src/views/DataPagesApp`, with `DataPageListView`, `DataPageEditorView`, `DataPageViewerView`, `DataPageShareModal` |
| Permission keys `dashboards__can_view_dashboard` and the rest | `data_pages__can_view_data_page` and the rest. Never stored |
| Route parameter `$dashboardId` | `$dataPageId`. The folder `$workspaceSlug/dashboards` moves to `$workspaceSlug/pages` in M22 |
| Onboarding key `first_dashboard`, steps `build_dashboard`, `share_dashboard` | `first_data_page`, `build_data_page`, `share_data_page` |
| Chat tags `<dashboard_card>` and `<dashboard_maps>` | `<data_page_card>` and `<data_page_maps>`, **in M22**, with the new prompt version |
| Chat tool `add_dashboard_block` | `add_data_page_block`, **in M22**, with the new prompt version |
| Older chat tool on the server, `addDashboardBlock` | Keeps its name until it changes **in M22**, with `add_dashboard_block` |
| Argument `dashboard` of that tool | Renamed **in M22**, with the tool |

## Saved data (M04)

| Saved data | What happens to it | If missed |
| --- | --- | --- |
| Values stored as an enum: `comment_gadget_refs`, `resource_shares`, `role_group_app_roles`, `usage_analytics_events.app` | Nothing. Renaming the value changes every row | |
| Comment bodies and `comment_revisions` (`"gadgetType": "dashboard"`) | The two values are rewritten in the stored JSON, with the comment triggers off | Mentions lose their link, with no error |
| `workspace_invites.role_overrides` (`"app": "dashboards"`) | Rewritten | The person gets a different role than was chosen |
| Usage events: name, `dashboardId`, surface, and `"resourceType": "dashboard"` in `resource.ownership_transferred` | Rewritten. The list of accepted events takes only the new names | Reports split in two |
| `user_nux_progress`: key, steps, and the column's default `'first_dashboard'` | Renamed, including the default | Everyone sees the finished tutorial again |
| Plan limit column | Renamed in place. No second column | An empty limit means unlimited |
| Browser database `LocalPublicDataset`, keyed by `[dashboardId+datasetId]` | Version 12 deletes the store, version 13 creates it with the new key | A key cannot change in place. The rows are downloaded copies |
| `ava.chat.dashboardCards...` in browser storage | Read once under the old key, written under the new | A block already added could be added twice |
| Chat attachments in browser storage, `ava.chat.tray.*` and `ava.chat.context.*`, which hold `gadgetType` | The two values are translated while reading | The attached item disappears, with no message |
| The saved query cache | `CACHE_SCHEMA_VERSION` goes up by one, as its comment asks when a stored value is renamed | The app shows old values until it reloads its data |
| Saved chat threads with old tool names, mention tokens (`@{dashboard:<id>}`) and card names (`agent-dashboard-block`) | Translated while reading, never rewritten | Old cards and mentions stop showing |
| Desktop `dashboards` table | New name in `ACTIVE_TABLES`, old name in `DEPRECATED_TABLES` | The generator stops with an error |
| Plugin reserved tool names | Both `add_dashboard_block` and `add_data_page_block` are reserved | A plugin could take a built-in name |

- **Comments must not look edited.** The migration turns the triggers on `public.comments` off, updates, and turns them on again in the same transaction. `"gadgetType": "dashboard"` can be matched exactly, because the same characters typed by a person are stored with escaped quotes.
- **Accepting an invite with an unknown app name** stops with a message.

## The migration (M04)

1. **It is written by hand.** The generator would drop the table and create a new one. `20261017112819_rename_catalog_entries_to_catalog_listings.sql` shows the way. Edit `supabase/schemas/` to the final state, write the migration, then ask the generator for the difference. It must be empty.
2. **One file, one transaction,** including the storage rules. Migrations are applied file by file, so a failure between two files would leave half a rename.
3. `set local lock_timeout = '3s'` first, so a busy moment makes it fail and not queue everyone.
4. Rename types, values, table, constraints, triggers and policies. Drop and recreate the four indexes, because the desktop generator cannot rename one.
5. **Create new functions and drop the old ones after the rules point to the new.** A parameter cannot be renamed by replacing a function. Each new function needs its own `revoke` and `grant`.
6. Update the saved data above.
7. **No view with the old name.** It would not cover the renamed values, and it would hide missed names until it is dropped.
8. The local replay list in `supabase/config.toml` names `20260816020300_STORAGE-dashboard-snapshot-buckets.sql`, which would bring the old rules back after a reset. Replace it with a repeatable file that holds the new rules. `99.storage.sql` mirrors them.

**The main danger is a missed name inside a function body.** The database does not check bodies when something is renamed. A missed one fails only when someone uses it.

## The script (M04)

- Renames files, folders, identifiers and imports. Kept in the repository until P2, so that a branch stacked on M04 is brought up to date by running it again.
- Skips text inside Lingui macros, addresses in the app, `add_dashboard_block`, applied migrations, generated files, and `AvaPage` names.
- Running it twice changes nothing the second time.
- **Size:** about 570 source files and 420 test files, about 12,000 lines.

## Published files (M04)

`ava data-pages copy-files`, with `--dry-run`, `--reverse` and `--clean-up`. Only the owner runs it against production.

1. No row or file stores a path. `SnapshotStorageUtils`, `PublicDatasetParquetStorageClient`, `WorkspaceDeletion` and two SQL functions build it. All change to `data-pages/` in M04.
2. It copies only what a published row points to: the current `snapshot_revision`, in the bucket that matches its visibility. That includes the oldest form without a revision folder, and map files. Half-finished publishes are skipped, because the app already starts those again.
3. A published revision never changes, so a copy with the same content is skipped.
4. **The second run comes after the database change.** Before it, the old app can still publish to the old folder.
5. The second run makes `data-pages/` match the published rows exactly. It also deletes copies whose page was unpublished, published again or deleted in between.
6. It reads `dashboards` before the change and `data_pages` after it.
7. **The visitor check uses the public key,** so it proves the access rules as well as the files. Pages shared inside a workspace are checked while signed in, on staging.
8. Before the change nobody but the server can read `data-pages/`. After it, the same holds for `dashboards/`. Both are tested, as a visitor and as a member.
9. Deleting a workspace clears both folders until the clean-up. That extra entry is removed afterwards.
10. Never rename rows of `storage.objects` with SQL. The files would not move.

## Production steps

Release P2. The owner runs every step. M04 delivers the runbook with exact commands and click paths, and it is rehearsed on staging first.

| When | Step | Result |
| --- | --- | --- |
| At least 14 days before | Release P1, with M02 | Open tabs learn to wait out the change |
| Before | #380 and #383 are merged. Merge or close the branch `feat/ava-873-dashboard-chat-title-placement`. List reports or scripts outside the repository that use the old names. Confirm how the website is held (below) | Nothing left on old names |
| The day before | Copy command | Copies every published file and compares it. Nobody can open the copies yet |
| The day before | Tell people when Avandar will be away, and that unsaved edits are lost | |
| Release, at a quiet hour | Check the backup, then merge to `main` | After about 15 minutes of tests, database and server change together. **The interruption starts** |
| Right after | Copy command again | Copies what is new, removes what is stale, opens every public page's files as a visitor |
| Only if every file passes | Promote the website | **The interruption ends**, after about 5 to 10 minutes |
| Right after | Delete the edge function `dashboards` | |
| A day later | Read-only check for old names | Open tabs may have saved some in comments or invites. If so, the same update runs again |
| A week later | Clean-up command | Checks every file again, then **deletes the old folder for good** |

**Holding the website.** Merging to `main` also builds the website. It must not go live before the files are checked. The host documents this: with ["Auto-assign Custom Production Domains" turned off](https://vercel.com/docs/deployments/promoting-a-deployment), a push to the production branch builds a deployment that waits until someone promotes it. The owner confirms before P2 that the project has the setting, and turns it back on afterwards.

**People with an old copy of the app.** Browsers keep one, and reloading does not replace it. With P1 installed, the app clears it by itself. Someone who has not opened Avandar since P1 sees an error until they reload or press "Update". For this release only, the new version takes over at once (`skipWaiting`). Normally it waits, so that an import in another tab is not interrupted, and it goes back to that afterwards.

### Going back

Written and tested before the release, also with a browser that has already opened the new version.

1. Copy files published since the change back to the old folder (`--reverse`).
2. Run the prepared migration that restores the old names.
3. Deploy the previous server code.
4. Promote the previous website, and check the setting above again.

After the clean-up, step 1 copies every file. Database backups do not contain files, so until the clean-up the old folder is their only backup.

### Tests for M04

| Test | Proves |
| --- | --- |
| Reset an isolated database, then generate a migration. It is empty | Nothing was dropped and recreated |
| An upgrade test with realistic rows: ids, owners, visibility, shares, limits, invites and onboarding are the same | Data survives |
| The same test counts comment revisions and activity entries | No comment looks edited |
| Search every function body for "dashboard", with a short written list of exceptions, and call each rewritten function once | No missed name |
| Access tests for the table and both folders, as a visitor, a member and another workspace | Nothing became more visible |
| Published pages from every storage form, opened signed out | Public links work |
| Going back, then forward again | The way back works |
| The whole thing on staging, with the interruption timed | The real release path |
| The page parser's tests for a chart's current query pass after the rename, for insert and update | A chart's settings keep only its current query |

`exact_data_api_grants.test.sql` lists the table by name. The older upgrade tests `dashboard_visibility` and `dashboard_snapshot_revision` build a table with the old name, and must be adapted or retired. The `data_pages_publish_settings` upgrade test is retired with them: M01's migration is released to production with P1, at least 14 days before the rename's P2, and M04 must not be released before M01 is applied in production.

## Words people see

Milestone M22, released with the switch (M19) as P4.

### What changes

| What | Size |
| --- | --- |
| 119 English messages in 79 files | Each needs a new translation in 7 languages: 833, generated. Never by find and replace, because grammar changes with the noun |
| Six lines on the billing screen, in `shared/config/FeaturePlansConfig.ts` | "Create up to 5 dashboards" is removed |
| Seven chat replies, in `parseDashboardBlock.ts` | "Added a quote to your page." |
| The app name on the access-denied screen, and the title for new items | "Untitled page". Saved names are people's own data and stay |
| `/<workspace>/dashboards` | `/<workspace>/pages`, with one redirect that keeps the rest of the address and the query |
| The assistant | A new prompt version. Older versions stay as they are, because open tabs ask for them |

### Sentences to rewrite, not swap

"Page" already means the screen someone is on, so a plain swap reads like a broken browser.

| Today | New |
| --- | --- |
| Unable to load dashboard | We couldn't open "{name}" |
| This dashboard is no longer available. | "{name}" was deleted or is no longer shared with you |
| Dashboard not ready | Your page is still loading its data |
| Dashboard tile, Open dashboard tile | Chart on a page, Open the page at this chart |
| Dashboard filters don't apply to this map yet. | Page filters don't apply to this map yet. |
| "On this page", in the chat's attach menu | On your screen |

### Easy to miss

- **The chat reads the address to know what is open,** in `makeChatPageContextFromPathname.ts` and `parseAgentPageRoute.ts`. Onboarding does too, in `isNuxMilestoneRouteCurrent.ts`. If they miss the new address nothing fails. The assistant just forgets which page is open.
- **The assistant's instructions already use "page"** for the current screen. The new version calls that "the current screen", and says that people call a dashboard a page. The offline prompt changes too.
- **`max_dashboards_allowed`** is dropped with the billing line.
- **The capture script** of the video tool clicks a link named "Dashboards".
- **Living docs:** `PRODUCT.md`, `DESIGN.md`, and the files under `docs/` outside `archive/`, `specs/` and `code-walkthroughs/`. A nomenclature page explains "page", "data page" and "page type".

### Outside the repository

The marketing site, help pages, app listing text, and plan names and descriptions at the billing provider. The owner changes them on the day of P4, from the list M22 delivers.
