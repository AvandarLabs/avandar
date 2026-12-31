# Rename dashboards to data pages

<small>Prepared December 30, 2026</small>

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>1,334</td><td>Insertions (+)</td><td>33,244</td></tr>
> <tr><td>Added</td><td>81</td><td>Deletions (-)</td><td>20,431</td></tr>
> <tr><td>Deleted</td><td>42</td><td>Net change</td><td>+12,813</td></tr>
> </table>

</small>

## 1. Purpose

Across the application, database, edge functions, and published storage buckets, internal identifiers still use the word "dashboard" while the product is moving to "data page<sup> G4</sup>". Changing every layer with a plain text replace or an auto-generated database diff breaks user data: a generated migration drops the table and every saved page, SQL cannot move files in object storage, and open browsers hold cached API replies, local storage entries, and an IndexedDB table keyed by the old name. Users must see no difference in on-screen copy, URLs, or downloaded filenames, and operators need a tested way back in both directions.

This change:

- Renames code, tests, schemas, and comments with an idempotent script and targeted hand edits while preserving user-visible text and filenames (§4).
- Renames tables, enums, functions, policies, analytics events, and saved JSON values in one database transaction (§5).
- Copies published page files from `dashboards/` to `data-pages/` and verifies every public file before cutover or clean-up (§6).
- Keeps open browsers, offline caches, and desktop sync working forward and back across the rename (§7).
- Renames the data-pages edge route, rejects invalid workspace invite role overrides<sup> G9</sup> before acceptance, and preserves the server chat tool name (§8).

## Decisions made for you

Made during planning and building so that work could continue. The owner has not
confirmed them.

### Unsaved work when the update message appears (2026-12-26)

**Question.** The update message can appear while something is not saved yet.
Does the page still reload by itself?

**Chosen.** The automatic reload waits while an upload is running or a map is
still saving. After 30 tries, "Try again" reloads and the browser asks first.
Unsaved edits on a dashboard are lost, as the notice before the update says, and
do not hold the reload. Each minute of waiting counts as a try, so the button
appears after about 30 minutes at the latest. The work behind the message has to
keep running, so the message lies over the app and does not replace it.

**Why.** An upload or a map save can still succeed, so waiting saves work.
Dashboard edits cannot be saved by the old version once its table has a new
name, so waiting would only keep people on a screen that never changes.

| Also considered | Why not |
| --- | --- |
| Reload whatever is open | Breaks off uploads that would have finished |
| Also wait for unsaved edits on a dashboard | They can never be saved, so the page would never recover by itself |

**Recommendation followed:** yes, and added that waiting counts as tries.

**Affects.** The notice people get before the rename must say, in plain words,
to save open dashboards first.

**To change it.** One condition in one place.

### Published pages that were broken before the rename (2026-12-26)

**Question.** After the rename, the website goes live only if every published
file passes a check. A page whose file is already missing today would block
that. Does it?

**Chosen.** No, under narrow conditions. Only one thing counts as broken before:
the file was already missing from the old folder in the copy run the day before,
for the same page, the same publication and the same file. That run writes the
list and shows it to the owner. A file that exists and was copied wrongly, a
file a visitor cannot open, or a page published again since then blocks as
before. The last check shows both lists. Whether to go live stays the owner's
step.

**Why.** The check has to prove that the rename broke nothing. A file that was
already gone says nothing about that, and finding it during the interruption
would keep everyone waiting for a problem that is not new. Seeing the list a day
earlier leaves time to repair a page or unpublish it.

| Also considered | Why not |
| --- | --- |
| Every page must pass, so broken ones are repaired or unpublished first | One old page nobody opens could stop or lengthen the release |

**Recommendation followed:** yes, and narrowed what counts as broken before.

**Affects.** The copy command keeps the list from the day before and reads it in
its last run. The rename reference says "Only if every file passes", and this is
how that is meant.

**To change it.** One rule in the command, until the release.

## 2. Background technical context

```text
apps/
├── ava-cli/src/DataPagesCli/
│   └── CopyFilesCli/                    (new)
└── desktop/sync/
    └── syncable-tables.ts               (changed)
scripts/
└── rename-dashboards-to-data-pages/     (new)
shared/models/
└── DataPage/                            (changed)
src/
├── components/
│   └── ChatPanel/                       (changed)
├── db/dexie/
│   └── dexieVersions/                   (changed)
└── views/
    └── DataPagesApp/                    (changed)
supabase/
├── functions/
│   ├── chat/PostChatMessages/           (changed)
│   ├── data-pages/                      (changed)
│   └── workspaces/                      (changed)
└── schemas/                             (changed)
vite.config.ts                           (changed)
```

<small>

| Unit | What it is |
| --- | --- |
| `CopyFilesCli` | The `ava data-pages copy-files` CLI command that copies published page snapshots<sup> G8</sup> between storage folders and checks anonymous visitor access. Reads the `dashboards` or `data_pages` table and operates on the `published` and `published-private` buckets. |
| `syncable-tables.ts` | The manifest listing which Postgres tables the desktop app mirrors into local SQLite for offline viewing. Read by the desktop Postgres-to-SQLite migration generator when translating migrations in `supabase/migrations/`. |
| `rename-dashboards-to-data-pages` | The standalone script that rewrites TypeScript, SQL, Markdown, and config files from `dashboard` to `data_page`. Also holds the rollback patch (`way-back.patch`) and post-release stale-tab<sup>G11</sup> SQL scripts. |
| `DataPage` | The shared domain model for a dashboard page, its visibility, and its layout config. Written to the `data_pages` table through `DataPageClient`, and houses `translateStoredNames` for reading legacy `localStorage` entries. |
| `ChatPanel` | The in-app chat sidebar where users ask the assistant to build charts and dashboard blocks<sup> G3</sup>. Holds the `localStorage` stores for chat page cards<sup> G1</sup>, attached context items, and persisted chat threads. |
| `dexieVersions` | The browser IndexedDB schema history managed by Dexie<sup>G5</sup>, including the cached `LocalPublicDataset` store for published pages. Upgrades automatically on page load when a newer app version opens an older database. |
| `DataPagesApp` | The dashboard editor, share dialog, QR code download, and PDF export screens. Calls `DataPageClient` to save, publish, and unpublish pages while keeping user-facing copy and URLs on "dashboard". |
| `PostChatMessages` | The Supabase Edge Function that runs the hosted chat assistant against OpenRouter. Builds the system prompt, registers the `addDashboardBlock` tool schema, and parses returned block tool calls. |
| `data-pages` | The Supabase Edge Function handling data-page HTTP routes, including public slug uniqueness checks against `public.data_pages`. Replaces the previous `dashboards` edge function route prefix. |
| `workspaces` | The Supabase Edge Function handling workspace membership and invite acceptance routes. Validates invite `role_overrides` before marking a `workspace_invites` row accepted. |
| `schemas` | The declarative Postgres SQL files defining tables, enums, functions, RLS policies, and storage bucket rules. Compared against `supabase/migrations/` by `supabase db diff`, with its published-bucket storage rules mirrored locally by `supabase/storage/published_buckets.sql`. |
| `vite.config.ts` | The frontend build configuration, including the PWA service worker plugin. Controls service worker takeover (`skipWaiting`) and the Supabase REST runtime cache name. |

</small>

## 3. Shape of the solution

This change coordinates five strands that execute at different moments across development, release cutover, browser startup, and rollback. The mechanical rename script (§4) rewrites repository source files once during development (and on demand for rebasing branches) while leaving an explicit boundary for hand-edited files and user-facing strings. At release cutover, the database migration (§5) flips Postgres objects and storage policies atomically from `dashboards` to `data_pages`, while the published-file copy command (§6) pre-copies storage objects beforehand, verifies hashes and anonymous visitor access right after the database flips, and deletes the old `dashboards/` folder a week later. Once the new web build is promoted, client compatibility layers (§7) translate legacy browser records on read, re-key IndexedDB across two schema versions, rotate offline caches, and support an explicit rollback patch plus post-release SQL scripts that repair rows written by stale tabs<sup> G11</sup>. Independently at the server boundary, edge function updates (§8) rename the `data-pages` route, reject workspace invites carrying invalid or legacy per-app role overrides<sup> G9</sup> before marking them accepted, and keep the server chat's model-facing tool name matched to the active prompt.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 320}}}%%
flowchart TD
  Script["1. Mechanical rename script (§4)<br/>Rewrites TS, SQL, Markdown, and paths<br/>(commit d6c680fe7) + hand edits"]
  PreCopy["2. Pre-cutover file copy (§6)<br/>ava data-pages copy-files copies<br/>dashboards/ to data-pages/<br/>(readable only by server)"]
  Migration["3. Atomic database cutover (§5)<br/>Single-transaction SQL renames tables,<br/>enums, functions, policies, and JSONB"]
  PostCopy["4. Post-cutover file verification (§6)<br/>Copies deltas, prunes stale copies,<br/>and probes public files as<br/>an anonymous visitor"]
  Client["5. Browser and edge runtime (§7, §8)<br/>Translates localStorage, upgrades Dexie<br/>v11 to v13, rotates caches, guards invites"]
  Rollback["6. Tested way back (§5, §6, §7)<br/>copy-files --reverse + reverse SQL +<br/>way-back.patch (Dexie v14 to v15)"]

  Script -->|"produces renamed source & schemas"| Migration
  PreCopy -->|"records pre-existing missing files"| Migration
  Migration -->|"switches storage RLS to data-pages/"| PostCopy
  PostCopy -->|"exit 0 gates<br/>website promotion"| Client
  Client -.->|"if cutover is reverted"| Rollback
```

> *Each layer flips in a fixed order so no visitor or signed-in user sees a partial rename: storage objects are copied before the database switches storage policies, and the new frontend is promoted only after anonymous visitor checks pass.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **RLS** | Postgres Row-Level Security policies controlling which storage folder visitors and signed-in users can read. |
> | **Dexie<sup>G5</sup>** | The browser IndexedDB wrapper that upgrades the local offline database across numbered schema versions. |
> | **way-back.patch** | Patch applied to a reverted pre-rename build so browsers on Dexie<sup>G5</sup> v13 can upgrade forward to v15 instead of failing to open v11. |

## 4. A context-aware TypeScript, SQL, and Markdown renamer separates code, stored values, and user-facing copy

This section covers the first strand: how `scripts/rename-dashboards-to-data-pages/` rewrites repository files without corrupting translated UI copy, app URLs, or database strings, how to verify commit `d6c680fe7` without reading 1,242 files by hand, and which files required manual edits after the script ran.

### 4.1 How the script classifies each occurrence of "dashboard" by language and syntax context

A plain search-and-replace fails because the single English word `dashboard` maps to five outcomes depending on syntax context: camelCase or PascalCase for code (`dataPage`, `DataPage`), snake_case for stored values and SQL identifiers (`data_page`, `data_pages`), hyphenated slugs for storage and edge function folders (`data-pages/`), spaced words in comments (`data page`), or unchanged text for user-facing strings, URLs, and explicitly deferred identifiers.

`scripts/rename-dashboards-to-data-pages/main.ts` lists tracked files with `git ls-files -z`, excludes two path sets (`SKIPPED_PATHS` for generated artifacts, historical migrations, desktop migrations, the video producer, agent skills, and static docs; `OLD_NAME_PATHS` for files that intentionally hold both names such as the runbook, `DataPagesCli/`, `translateStoredNames/`, `dexieVersions`, `syncable-tables.ts`, `published_buckets.sql`, `function_bodies.test.sql`, `old_snapshot_folder.test.sql`, and `*.oldNames.test.ts(x)`), and dispatches each file by extension to `renameTypeScript`, `renameSql`, `renameMarkdown`, or `RenameWords`.

```mermaid
%%{init: {'themeVariables': {'fontSize': '18px'}, 'flowchart': {'wrappingWidth': 300}}}%%
flowchart LR
  Entry["main.ts walks tracked files<br/>skips SKIPPED_PATHS and OLD_NAME_PATHS"]
  TS["TypeScript (.ts, .tsx, .mts)<br/>AST walk via typescript compiler API"]
  SQL["SQL (.sql)<br/>Tokenizes comments, double-quoted names,<br/>and single-quoted literals"]
  MD["Markdown (.md)<br/>Keeps plain 'dashboard' in prose;<br/>renames embedded names,<br/>backticks, and TS/SQL fences"]
  Other[".po, .css, .toml, .json, .sh, .yml/.yaml, .js/.mjs<br/>Renames placeholders, config values, or keys"]
  TSText["Skip Lingui calls/JSX,<br/>isToolParameter, isShownWord;<br/>protect addDashboardBlock<br/>in PostChatMessages/"]
  TSIdent["Identifiers: value context for<br/>database.types.ts and<br/>VALUE_SIBLINGS/VALUE_NAME_PATHS;<br/>code context otherwise"]

  Entry --> TS
  Entry --> SQL
  Entry --> MD
  Entry --> Other
  TS --> TSText
  TS --> TSIdent
```

> *Only TypeScript files require full AST classification; SQL and Markdown separate comments, identifiers, and embedded code blocks lexically before calling `RenameWords`.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **SKIPPED_PATHS** | Generated artifacts, historical migrations, desktop migrations, video producer, agent skills, and static docs skipped by the renamer. |
> | **OLD_NAME_PATHS** | Files that intentionally hold both `dashboard` and `data_page` names, such as the runbook, copy CLI, and compatibility tests. |
> | **isToolParameter** | Predicate matching the `dashboard` argument of the client assistant tool `add_dashboard_block`, which stays unchanged. |
> | **isShownWord** | Predicate matching user-visible `"dashboard"` strings in plain-text gadget<sup>G6</sup> fallbacks and PDF filenames. |
> | **VALUE_SIBLINGS** | Sibling property names (such as `dataset` or `gis`) that mark an adjacent `dashboard` key as a stored snake_case value. |
> | **VALUE_NAME_PATHS** | Five files where `dashboard` or `dashboards` keys and property accesses are stored values even without sibling clues. |
> | **value / code context** | Renamer mode choosing snake_case (`data_page`) for stored values versus camelCase/PascalCase (`dataPage`) for code identifiers. |

Inside `renameTypeScript.ts`, the compiler API visits every AST node while propagating an `isTranslated` flag from Lingui<sup>G7</sup> tags (`t`, `msg`, `defineMessage`), calls (`plural`, `select`, `selectOrdinal`, `t`, `msg`), and JSX elements (`Trans`, `Plural`, `Select`, `SelectOrdinal`). Comments are collected separately across every token, skipping `JsxText` ranges so on-screen text is never treated as a comment.

**File: `scripts/rename-dashboards-to-data-pages/renameTypeScript.ts`**

```typescript {5-14,18-24}
function _visitLeafNode(
  options: Readonly<{ ctx: RenameContext; node: ts.Node; isTranslated: boolean }>,
): void {
  const { ctx, isTranslated, node } = options;
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
    const context =
      ctx.fileName === DATABASE_TYPES_PATH ||
      (ts.isIdentifier(node) &&
        RenameTypeScriptPredicates.isValueKey({
          node,
          fileName: ctx.fileName,
        }))
        ? "value"
        : "code";
    _recordEdit({
      ...
    });
  } else if (
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
    !isTranslated &&
    !RenameTypeScriptPredicates.isShownWord(node)
  ) {
    _visitStringLiteralNode({ ctx, node });
  }
}
```

The highlighted identifier branch switches between `"value"` and `"code"` context so object keys sitting beside sibling app or resource names (`VALUE_SIBLINGS` such as `dataset`, `data_sources`, `gis`, `dashboard_tile`) become `data_page` or `data_pages` rather than `dataPage`, except when `app` is also a sibling (which marks chat page-context<sup> G2</sup> objects whose key is a code field). The highlighted string-literal guard skips translated Lingui<sup>G7</sup> text and two narrow user-facing string locations identified by `RenameTypeScriptPredicates.isShownWord`: `"dashboard"` inside `GADGET_PLAIN_TEXT_NOUNS` and inside `*PdfFilename` functions. Additionally, `_recordEdit` protects `addDashboardBlock` inside `supabase/functions/chat/PostChatMessages/` by temporarily substituting a sentinel character before renaming and restoring it afterward.

**Worked example.** Consider a single TypeScript snippet combining six different roles of the word `dashboard`:

| Input token or string | Classifier path | Output | Why |
| --- | --- | --- | --- |
| `const dashboardId = params.dashboard;` | `dashboardId` -> code identifier; `params.dashboard` -> `isToolParameter` returns `true` | `const dataPageId = params.dashboard;` | `params.dashboard` is the argument of the client-side Data Agent's `add_dashboard_block` tool (distinct from the server chat's `addDashboardBlock` tool) and stays until the prompt updates |
| `{ dataset: "a", dashboard: "b" }` | `isValueKey` sees sibling `dataset` in `VALUE_SIBLINGS` | `{ dataset: "a", data_page: "b" }` | Stored enum map keyed by `gadget_type` |
| ``t`Open dashboard` `` | `isLinguiNode` sets `isTranslated = true` | ``t`Open dashboard` `` | User-visible translated UI copy stays |
| `"/public/dashboards/" + id` | `_renameValue` masks `/dashboards` with `\u0000` before renaming | `"/public/dashboards/" + id` | Printed QR codes and copied links keep `/dashboards` |
| `"published/dashboards/" + id` | `PUBLISHED_FOLDER_REGEX` matches `published/dashboards` | `"published/data-pages/" + id` | Storage bucket folder moves to `data-pages/` |
| ``// Uses `dashboards` table`` | `_renameComment` sends backticked name to `_renameValue` | ``// Uses `data_pages` table`` | Prose stays words; backticked SQL identifier becomes snake_case |

Running `node scripts/rename-dashboards-to-data-pages/main.ts --check` on `HEAD` prints `0 files would change.` and exits `0`, proving the script is idempotent so pre-rename branches can merge `develop` and run it directly.

### 4.2 Verifying the mechanical rename commit (d6c680fe7) by re-running the script on its parent (6bfdb9cb3)

Because commit `d6c680fe7` touches 1,242 files (`14,655` insertions and `14,655` deletions) solely as the output of `scripts/rename-dashboards-to-data-pages/main.ts` run on commit `6bfdb9cb3`, reviewers can verify it mechanically instead of reading those files line by line.

In a throwaway checkout or worktree at `6bfdb9cb3` (fetching the pull request head first if this branch has already been squash-merged):

```sh
pnpm install
node scripts/rename-dashboards-to-data-pages/main.ts
git add -A
git diff --cached --stat d6c680fe7
```

That diff prints nothing, proving `d6c680fe7` contains zero hand edits beyond the script's output at `6bfdb9cb3`.

Commits after `d6c680fe7` refined the script to preserve four narrow strings that the original run had renamed. Running the script from `HEAD` on `6bfdb9cb3` differs from `d6c680fe7` in those four places:

| Preserved behavior | Files that differ when running the `HEAD` script on `6bfdb9cb3` |
| --- | --- |
| Plain-text fallback for a gadget<sup>G6</sup> link to a data page<sup> G4</sup> stays `[dashboard]` | `shared/models/RichTextDocument/RichTextDocument.ts`, `src/components/RichText/Gadget/GadgetNodes/GadgetNodes.test.ts`, `src/components/RichText/RichTextComposer/__tests__/RichTextComposer.gadgets.test.tsx`, `docs/architecture/gadgets.md` |
| Default filename for an untitled PDF export stays `dashboard.pdf` | `src/views/DataPagesApp/DataPageEditorView/ExportPdfModal/ExportPdfModal.tsx` |
| Downloaded QR code filename stays `dashboard-qr-<time>.png` | `src/views/DataPagesApp/DataPageShareModal/ShareUrlQrModal/ShareUrlQrModal.tsx` |
| Server chat tool name in prompts, tool definitions, and parser stays `addDashboardBlock` | `supabase/functions/chat/PostChatMessages/` (`buildSystemPrompts.ts`, `makeChatToolConfigFromOptions.ts`, `parseOpenRouterResponse.ts`, `parseDataPageBlock.ts`, and tests under `PostChatMessages/`) |

### 4.3 Places edited by hand because syntax alone cannot distinguish code keys from stored values

After the mechanical pass, a small set of files required manual edits because their syntax is ambiguous to an AST or regex pass, or because `SKIPPED_PATHS` excluded their directories.

| Category | Representative files | Why the script could not decide |
| --- | --- | --- |
| Chat page-context<sup> G2</sup> key `dataPage` | `shared/agent/pageContext/buildAgentPageContextBlock.ts`, `src/components/ChatPanel/useAvandarChatRuntime/agentPageContext/createAgentPageContext.ts`, `getAvaPageMetadataFromDataPage.test.ts` | A quoted property name looks like a stored value, but this field is a camelCase code property |
| Stored role lookup `appRoles.data_pages` | `src/views/DataPagesApp/DataPageEditorView/DataPageEditorView.tsx` | Property access on `appRoles` looks like a code identifier, but its key is the stored `app_type` enum value |
| Edge function hyphenated slug `data-pages` | `supabase/functions/data-pages/DataPagesRoutes/DataPagesRoutes.ts`, `.types.ts`, `.test.ts`, `supabase/config.toml` | Edge function route prefixes use hyphens rather than camelCase or snake_case |
| CLI prose built from string constants | `apps/ava-cli/src/UserCli/UserDeleteCli/UserDeletionText/UserDeletionText.ts` and `.test.ts` | Printed summary words (`"data page"`, `"data pages"`) sit inside string literals |
| Desktop SQLite table manifest | `apps/desktop/sync/syncable-tables.ts` | Needs `data_pages` in `ACTIVE_TABLES` and `dashboards` kept in `DEPRECATED_TABLES` for historical migration parsing |
| Browser and E2E helpers, fixtures, and string assertions | `tests/e2e/helpers/workspaceAppRouteExpectations.ts`, `createReleasableApiServer.ts`, `DataPageClient.fullDelete.test.ts`, `ChatViewEvent.test.ts`, `translateWithLlm.cli.test.ts`, `gadgets_search.test.sql`, `mapPublication.fixtures.ts`, `dataAgentTurnHelpers.offlineUnavailableMapChip.test.ts` | Mix of stored table names, object keys, and sentences asserted in tests |
| Error labels and comments | `publishDataPage.ts`, `unpublishDataPage.ts`, `resolveAgentDataPageTarget.ts`, `useShareableDataPageLimit.ts`, `useAddMapToDataPage.tsx`, `DataAgentHost.ts` | Script wrote `data_page` where human-readable error context or prose belonged |
| Video producer adapter imports | `apps/ava-video-producer/avandar-adapter/**`, `docs/using-avandar.md`, `storyboards/dashboards.json` | Directory is in `SKIPPED_PATHS`; only its imports pointing into renamed product files changed |

Four artifact families were regenerated from their tools rather than edited by hand: Lingui<sup>G7</sup> catalogs (`src/i18n/locales/*/messages.po` and `messages.ts`), the TanStack Router route tree (`src/routeTree.gen.ts`), Supabase TypeScript types (`shared/types/database.types.ts`), and the desktop SQLite migration (`apps/desktop/migrations/20261230023716_rename_dashboards_to_data_pages.gen.sql`).

## 5. A single-transaction database migration renames tables, enums, functions, policies, and saved JSONB in place

This section covers the second strand: how the Postgres schema and saved rows move from `dashboards` to `data_pages` without losing rows or triggering false edit history, how local and production storage rules isolate the old `dashboards/` folder, and how static analysis and a four-pass (back, forward, back, forward) upgrade replay prove the migration and its reverse both hold.

### 5.1 Ordered in-place migration steps and why generated diffs and partial renames fail

`supabase/migrations/20261230023716_rename_dashboards_to_data_pages.sql` is written by hand because `supabase db diff` (migra) does not detect table or column renames: it emits `DROP TABLE public.dashboards` and `CREATE TABLE public.data_pages`, destroying every row. Keeping the entire rename in one file guarantees Supabase executes it inside a single transaction, so any failure rolls back cleanly rather than leaving half the database renamed.

The migration executes in nine dependent stages:

1. **Lock guard and extension warm-up.** A `do` block calls `set_config('lock_timeout', '3s', true)` so a busy table aborts the migration instead of queuing live traffic behind an `ACCESS EXCLUSIVE` lock, and calls `extensions.word_similarity('', '')` to load `pg_trgm` into the session before replacing `rpc_gadgets__search`, which sets a `pg_trgm` parameter.
2. **Enum types and enum values.** Renames `dashboard_visibility` -> `data_page_visibility` and `dashboard_snapshot_transition_kind` -> `data_page_snapshot_transition_kind`, then renames enum values in place (`app_type`: `dashboards` -> `data_pages`; `resource_type`: `dashboard` -> `data_page`; `gadget_type`: `dashboard` -> `data_page` and `dashboard_tile` -> `data_page_tile`). Renaming an enum value updates every row storing that enum automatically (`comment_gadget_refs`, `resource_shares`, `role_group_app_roles`, `usage_analytics_events.app`).
3. **Table, column, constraints, and triggers.** Renames `public.dashboards` -> `data_pages`, `subscriptions.max_shareable_dashboards_allowed` -> `max_shareable_data_pages_allowed` (leaving `max_dashboards_allowed` untouched), all six primary/foreign/check constraints, and all seven triggers (including normalizing `tr_dashboards__set_updated_at` to `tr__data_pages__set_updated_at`).
4. **Indexes.** Drops and recreates the four secondary indexes (`idx_data_pages__slug`, `idx_data_pages__workspace_owner`, `data_pages__slug_unique_when_public`, `data_pages__slug_unique_per_workspace_when_internal`) instead of calling `ALTER INDEX ... RENAME`. The desktop SQLite migration generator parses this file directly, and SQLite has no `ALTER INDEX` syntax.
5. **Functions.** Functions whose parameter names and return column names do not change (10 functions) are renamed first with `ALTER FUNCTION ... RENAME` and then updated via `CREATE OR REPLACE FUNCTION`, keeping their grants, triggers, and calling RLS policies attached. `rpc_workspaces__private_resource_counts` changes its return column from `private_dashboard_count` to `private_data_page_count`, so it is dropped before recreation; the seven functions whose parameter names change are created under their new names with fresh `REVOKE`/`GRANT` statements, policies are repointed, and the seven old functions are dropped afterward.
6. **Table and storage RLS policies.** Renames four policies on `public.data_pages` in place with `ALTER POLICY ... RENAME`, and drops and recreates the authenticated `SELECT` policy on `public.data_pages`, the three policies on `public.data_pages__publish_settings`, and the nine published-bucket policies on `storage.objects` (both `published` and `published-private` buckets) so they call the renamed helper functions (`util__storage_object_data_page_id`, `util__auth_user_may_select_data_page`, `util__auth_user_can_write_data_page_snapshot_object`, `util__auth_user_can_delete_data_page_snapshot_object`).
7. **Analytics views and event intake.** Renames `analytics.activation` columns (`first_dashboard_published_at` -> `first_data_page_published_at`, `days_to_first_dashboard_published` -> `days_to_first_data_page_published`), replaces the view definition, adds `data_page.unpublished` to both the `usage_analytics_events` INSERT policy and `util__analytics_event_category` (categorized as `engagement` in `supabase/schemas/30.usage_analytics_events.sql` and verified by `analytics_event_category.test.sql` and `analytics_event_insert_policy.test.sql`).
8. **Saved JSONB and array rewrites with user triggers disabled.** Disables `trigger user` on `comments`, `workspace_invites`, and `user_nux_progress` inside the same transaction so rewriting stored JSON does not create phantom comment revisions or touch `updated_at`, then rewrites:
   - `comments.body` and `comment_revisions.body`: replaces `"gadgetType": "dashboard"` and `"gadgetType": "dashboard_tile"`. User-typed text containing those characters is JSON-escaped as `\"gadgetType\": \"dashboard\"` and therefore never matches.
   - `workspace_invites.role_overrides`: replaces `"app": "dashboards"` with `"app": "data_pages"`.
   - `user_nux_progress` (each user's new-user onboarding tutorial progress): updates the column default of `tutorial_key` to `'first_data_page'`, deletes any stray `'first_data_page'` row for a user who also has a `'first_dashboard'` row (preventing a unique-key violation if a tab from the other side of a rollback already created one), and renames `tutorial_key` and `completed_milestones` (`build_dashboard`, `share_dashboard`).
   - Re-enables `trigger user` on all three tables.
9. **Usage analytics backfill.** Updates `usage_analytics_events.event_name` (`^dashboard\.` -> `data_page.`) and rebuilds JSONB `payload` objects by renaming key `dashboardId` -> `dataPageId` and replacing `dashboard` -> `data_page` only inside six allowlisted payload keys (`milestoneKey`, `outcome`, `pageApp`, `resourceType`, `startedAtMilestone`, `surface`), leaving free-text fields like `errorMessage` untouched.

### 5.2 Repeatable local storage rules and blocking access to the old dashboards/ folder after cutover

In `supabase/config.toml`, `[db.seed] sql_paths` previously replayed the historical migration `20260816020300_STORAGE-dashboard-snapshot-buckets.sql` after local resets, which would reinstate the old `dashboards/` storage policies on top of the rename migration. This change replaces that entry with `supabase/storage/published_buckets.sql`, an idempotent script that mirrors the nine published-bucket policies in `supabase/schemas/99.storage.sql`, drops legacy policy names, and forces both `published` and `published-private` buckets to `public = false` so every download passes through `storage.objects` RLS.

Once the migration runs, `util__storage_object_data_page_id` and `util__storage_object_snapshot_revision` only parse paths under `data-pages/` and return `null` for `dashboards/`. Because a permissive prefix policy could still leak the old folder without calling those helpers, `supabase/tests/database/data_pages/old_snapshot_folder.test.sql` seeds identical files in both `dashboards/` and `data-pages/` across both buckets (committed revisions, active staged transitions<sup> G10</sup>, maps, and legacy zero-UUID dataset paths stored directly under `<pageId>/datasets/` without a `revisions/` segment) and probes `SELECT`, `UPDATE`, `DELETE`, and `INSERT` across six actors (anonymous visitor, workspace owner/admin, editor, viewer, workspace member without share, and another workspace's owner) during both an active publish and an unpublish/delete cleanup. Every actor gets `read 0, update 0, delete 0, insert 0` on `dashboards/`, while the matching control assertions on `data-pages/` prove the setup grants expected access.

### 5.3 Static PL/pgSQL checks and forward-and-back migration replay in a rolled-back transaction

Postgres parses PL/pgSQL function bodies lazily at runtime: renaming a table or column succeeds even when a rarely executed branch still references `public.dashboards`. Two tests close that gap in `pnpm test:db`:

- **`supabase/tests/database/function_bodies.test.sql`** runs two checks across `public`, `private`, and `analytics`. First, it runs `extensions.plpgsql_check_function_tb` over every PL/pgSQL function (passing a trigger's target table OID when checking trigger functions) and fails on any error. Second, it searches the full definitions of all functions, relations, views, columns, column defaults, RLS policies, constraints, non-internal triggers, and enums for `dashboard` (case-insensitive) after stripping five explicitly allowlisted strings: `max_dashboards_allowed` and the four user-facing or trigger error messages that remain until a later UI rename.
- **`scripts/test-data-page-publishing-migrations.sh`** runs `run_rename_replay` inside one rolled-back transaction against the local (already renamed) database:

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 380}}}%%
flowchart TD
  S1["1. data_pages_rename.reverse.sql<br/>Restores local DB to pre-rename schema"]
  S2["2. data_pages_rename.prelude.sql<br/>Seeds 5 pages, shares, invites, NUX,<br/>comments with escaped text, events, storage;<br/>snapshots rows_before"]
  S3["3. Rename migration + assertions.sql<br/>Verifies exact row diff, re-enabled triggers,<br/>untouched typed text, data-pages/ access;<br/>inserts stray first_dashboard NUX row"]
  S4["4. reverse.sql + restored.sql<br/>Verifies rows equal rows_before exactly<br/>and dashboards/ access returns;<br/>inserts stray first_data_page NUX row"]
  S5["5. Rename migration + assertions.sql<br/>Verifies second forward pass survives<br/>stray row and matches rows_expected"]

  S1 --> S2 --> S3 --> S4 --> S5
```

> *Starting from the renamed local database and running back, forward, back, and forward again exercises both directions of the SQL and proves each direction clears a stray `user_nux_progress` row left by a stale tab<sup> G11</sup>.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **NUX** | New-user onboarding tutorial progress stored in `user_nux_progress`. |

Three older upgrade replay tests (`dashboard_visibility`, `dashboard_snapshot_revision`, and `data_pages_publish_settings`) are deleted because their preludes construct a `dashboards` table that no longer exists after this migration: `docs/specs/2026-12-25-data-pages-rename-reference.md` records retiring all three tests and requires the publish-settings migration to ship to production at least 14 days before this cutover runs, alongside the update-wait screen release timed at 14 days or earlier in `docs/architecture/data-pages-rename-runbook.md`.

## 6. The published-file copy command mirrors storage objects across the cutover and gates promotion on visitor checks

This section covers the third strand: `ava data-pages copy-files` under `apps/ava-cli/src/DataPagesCli/CopyFilesCli/`, which bridges storage objects across the database cutover.

**No database column stores storage object paths, and SQL cannot move files in Supabase Storage.** Readers often assume a migration can rewrite `storage.objects.name`, which leaves the underlying blobs unmoved, or assume the CLI can list and mirror everything in `dashboards/`. Mirroring the entire bucket would copy abandoned drafts and stale revisions, while relying only on bucket listings would miss a file that a published page's JSON config expects but that is already absent from storage. `runCopyFiles` therefore inspects both storage buckets and every published row's `config` JSON, detects automatically whether the database is still on `dashboards` or already on `data_pages`, and supports three modes: `copy` (default), `--reverse`, and `--clean-up`, each with `--dry-run`.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  Step1["Step 1. RunCopyFilesHelpers.listByPath<br/>Lists source and target folders in<br/>published and published-private"]
  Step2["Step 2. createPublishedFilesStore.readPages<br/>Detects dashboards vs data_pages table;<br/>reads all rows and checks exact count"]
  Step3["Step 3. RunCopyFilesHelpers.getPageFiles<br/>Unions stored published paths with<br/>PublishedPageFiles.getNeededPaths(page)"]
  Step4["Step 4. _syncTargetFolder<br/>Compares size, eTag, uncached SHA-256;<br/>copies differing files and re-verifies"]
  Step5["Step 5. RunCopyFilesVisitor.pruneOutdatedCopies<br/>(copy mode only) Deletes stale target copies<br/>only if zero problems and page not busy"]
  Step6["Step 6. checkMissingFiles, checkFilesAsVisitor,<br/>and _cleanUpOldFolder<br/>Checks pre-change list, probes anon access,<br/>deletes source folder only in cleanUp"]

  Step1 -->|"files listed before<br/>page rows"| Step2
  Step2 -->|"guards cleanUp if<br/>DB unchanged"| Step3
  Step3 --> Step4
  Step4 -->|"problems block pruning"| Step5
  Step5 --> Step6
```

> *Listing storage before querying page rows prevents a concurrent publish from looking like an orphaned file, and every destructive step (`pruneOutdatedCopies` and `_cleanUpOldFolder`) is gated on zero earlier problems.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **anon** | Unauthenticated visitor requests made with `VITE_SUPABASE_ANON_KEY` to verify public bucket access and old-folder refusal. |
> | **cleanUp** | The `--clean-up` mode run a week after cutover to delete the old `dashboards/` folder once all checks pass. |
> | **busy** | A page with a non-null `snapshot_transition_kind`, meaning a publish or unpublish is currently in flight. |

### 6.1 How ava data-pages copy-files executes across copy, reverse, and clean-up modes

#### Step 1. `RunCopyFilesHelpers.listByPath`

Lists every file recursively in `sourceFolder` and `targetFolder` (`dashboards` -> `data-pages` in `copy` and `cleanUp`; `data-pages` -> `dashboards` in `reverse`) across both `published` and `published-private`, paginating at `LIST_PAGE_SIZE = 1000` under a concurrency cap of `MAX_PARALLEL_CALLS`. It produces two `Record<Bucket, Map<string, StoredFile>>` maps keyed by path below the folder prefix.

This step runs before querying Postgres. If page rows were read first and a user published a new revision between the two reads, the new files would appear in `targetFolder` without matching the earlier row snapshot and could be misclassified as outdated copies.

#### Step 2. `createPublishedFilesStore.readPages`

Probes `data_pages` with `.select("id").limit(1)` (not a `HEAD` request, because PostgREST returns no error body on `HEAD`, which `supabase-js` reads as an empty table). An error code of `PGRST205` selects `dashboards`; any other error aborts immediately. It then reads an exact row count (`count: "exact", head: true`) and paginates every row ordered by `id` via `readAllRows`.

If the deduplicated row count does not match `count`, `_readRows` throws an error naming the PostgREST **Max rows** setting and aborts before mutating anything; otherwise a silently truncated page list would make real published pages look unpublished and cause Step 5 to delete their copies. Rows with `snapshot_transition_kind !== null` (pages with a publish or unpublish currently in progress) are collected into `busyPageIds`, and `openFolder` is derived from the detected table (`data-pages` vs `dashboards`). In `cleanUp` mode, `runCopyFiles` exits `1` immediately if `openFolder !== targetFolder` (database still on `dashboards`).

#### Step 3. `RunCopyFilesHelpers.getPageFiles` and `PublishedPageFiles.getNeededPaths`

For each published page (`visibility !== "draft"` and `snapshot_revision !== null`), combines stored paths matching `PublishedPageFiles.isPublishedNow` with paths derived from the page's JSON `config` by `PublishedPageFiles.getNeededPaths`.

**File: `apps/ava-cli/src/DataPagesCli/CopyFilesCli/PublishedPageFiles.ts`**

```typescript {9-18,26-34}
function _getNamesInContent(config: unknown): string[] {
  const names = new Set<string>();
  const content = isPlainObject(config) ? camelCaseKeysDeep(config) : config;
  traverse(content, (node) => {
    if (!isPlainObject(node) || !isPlainObject(node["props"])) {
      return;
    }
    const props = node["props"];
    const rawSql = node["type"] === "DataViz" ? _getChartSql(props) : undefined;
    if (rawSql !== undefined) {
      _getDatasetIds(rawSql).forEach((datasetId) => {
        names.add(`datasets/${datasetId.toLowerCase()}.parquet`);
      });
    }
    const mapId = node["type"] === "Map" ? props["mapId"] : undefined;
    if (isString(mapId) && UUID_REGEX.test(mapId)) {
      names.add(`maps/${mapId.toLowerCase()}.json`);
    }
  });
  return Array.from(names);
}
...
export const PublishedPageFiles = {
  ...
  getNeededPaths: (page: Readonly<PublishedPage>): string[] => {
    const names = _getNamesInContent(page.config).filter((name) => {
      return page.visibility === "public" || !name.startsWith("maps/");
    });
    return names.map((name) => {
      return page.snapshotRevision === LEGACY_SNAPSHOT_REVISION &&
        name.startsWith("datasets/")
        ? `${page.id}/${name}`
        : `${page.id}/revisions/${page.snapshotRevision}/${name}`;
    });
  },
};
```

`_getChartSql` reads `props.nlQuery.rawSql` and falls back to `props.sql` for pages stored in the oldest content format. `_getDatasetIds` extracts table names with `node-sql-parser` and falls back to matching double-quoted UUIDs when DuckDB-specific syntax exceeds the Postgres parser. Without this derivation step, a file missing from both folders would never appear in `sources` or `targets` and would go unreported.

**Worked example.** Given two published pages:

| Page input | Extracted content | Expected storage paths (`PublishedPageFiles.getNeededPaths`) |
| --- | --- | --- |
| Public page `page-1`, `snapshotRevision = "00000000-0000-0000-0000-000000000000"` (legacy), `DataViz` with `props.sql = 'SELECT * FROM "A1B2C3D4-E5F6-4711-8ABC-DEF012345678"'`, `Map` with `mapId = "B2C3D4E5-F6A7-4812-9BCD-EF0123456789"`, and a second `Map` with `mapId = "not-a-uuid"` | Lowercased dataset UUID + lowercased valid map UUID (non-UUID `mapId` ignored) | `published`: `page-1/datasets/a1b2c3d4-e5f6-4711-8abc-def012345678.parquet` (legacy dataset path has no `revisions/` prefix) and `page-1/revisions/00000000-0000-0000-0000-000000000000/maps/b2c3d4e5-f6a7-4812-9bcd-ef0123456789.json` |
| Workspace page `page-2`, `snapshotRevision = "rev-2"`, `DataViz` with `props.nlQuery.rawSql` referencing dataset `d2`, `Map` with valid UUID `m2` | Dataset `d2` only (maps filtered out because workspace pages render maps live) | `published-private`: `page-2/revisions/rev-2/datasets/<d2>.parquet` |

#### Step 4. `_syncTargetFolder` and `RunCopyFilesHelpers.copyAndCompareFiles`

For every file present in `source`, `_isSame` compares source and target using a three-tier check: if `size` differs, they are different; if `eTag` matches, they are equal; otherwise `store.readHash` downloads both objects with `{ cacheNonce: randomUUID() }` and compares SHA-256 digests so CDN or storage caches cannot mask a replaced file.

In `copy` mode, differing files are deleted from `targetFolder` first (Supabase Storage refuses to copy over an existing object) and copied from `sourceFolder` (see §6.3 for why `reverse` and `cleanUp` modes refuse to overwrite differing files). When `toCopy` is non-empty, `copyAndCompareFiles` re-lists `targetFolder` once and re-runs `_compareFiles` on the copied subset (when `toCopy` is empty, it returns immediately without a redundant listing). Any remaining mismatch emits `Copied, but not the same:` and sets exit code `1`.

#### Step 5. `RunCopyFilesVisitor.pruneOutdatedCopies`

In `copy` mode only, `pruneOutdatedCopies` computes `outdated` as files in `targetFolder` absent from the currently published file set built in Step 3 whose page ID is not in `busyPageIds`. If any problem occurred in Step 4 (`hasProblems`), pruning is skipped and prints `Outdated copies kept for now: N` so an incomplete sync never removes fallback files. When deleting, `_deleteBucketFiles` checks `removedPaths` returned by the Storage API (because Storage returns no error when a path silently stays behind) and reports `Storage did not delete ...` for any path absent from the response.

#### Step 6. `checkMissingFiles`, `checkFilesAsVisitor`, and `_cleanUpOldFolder`

- **`checkMissingFiles`** finds expected files absent from both `source` and `target`. Before the database rename (`!isDatabaseChanged`), it writes the list to `.temp/data-pages-copy-files/<env>-missing-before-<copy|reverse>.txt` (where `<env>` is the loaded Ava CLI environment name such as `production` or `staging`, when not `--dry-run`) and treats those entries as non-blocking. After the database rename (`isDatabaseChanged`), it reads that file: entries that match the exact `<bucket>/<pageId>/...` line recorded the day before print `Missing before the change, so it does not count:` without failing; any newly missing file or newly published revision reports `Missing:` and exits `1`.
- **`checkFilesAsVisitor`** runs whenever `!isDryRun || mode === "cleanUp"`. For every non-missing file in the `published` bucket, it probes both folders with the anonymous key (`VITE_SUPABASE_ANON_KEY`): the `openFolder` must succeed (`mustOpen: true`) and the closed folder must fail (`mustOpen: false`). Workspace files in `published-private` are deliberately excluded from visitor probes because anonymous users can never open them; their count is printed separately.
- **`_cleanUpOldFolder`** runs only when `mode === "cleanUp"` and `allProblems.length === 0` (after all comparisons and visitor probes pass), deleting every file in `dashboards/` across both buckets (or printing `Would delete N files` under `--dry-run`).

### 6.2 Why visitor checks send a one-byte range header and require NoSuchKey for refusals

Two storage API details required targeted handling in `createPublishedFilesStore.ts`:

| Storage behavior | How `createPublishedFilesStore.ts` handles it | What breaks without it |
| --- | --- | --- |
| Local Supabase Storage hangs when a `Range` header asks for more bytes than the object contains (e.g., `bytes=0-15` on a tiny file) | Wraps `visitorClient`'s `fetch` to set `Range: bytes=0-0` | Visitor checks hang indefinitely on small local test files |
| Storage returns HTTP 400 for both an RLS refusal and an invalid `VITE_SUPABASE_ANON_KEY` | Checks `error.code === "NoSuchKey"` to return `false` (refused); any other error throws and emits the `NEXT_STEPS.checkFailed` remediation line asking the operator to verify the connection and `VITE_SUPABASE_ANON_KEY` | A misconfigured anon key would make the closed-folder check appear to pass as "refused" |

Every visitor download also passes `{ cacheNonce: randomUUID() }` so an upstream CDN cannot serve a cached response granted under the previous storage policy.

### 6.3 Why reverse mode never overwrites differing files and clean-up refuses to run before the database rename

Two mode-specific invariants protect the only backup of published files (database backups do not contain storage objects):

- **Reverse mode (`--reverse`) never overwrites or deletes.** In `_syncTargetFolder`, any file that already exists in `dashboards/` (`target`) with different content is placed in `kept` rather than `toCopy`, producing `Not the same in dashboards/: ...` with instructions for the operator to inspect both copies manually. Step 5 (`pruneOutdatedCopies`) is also skipped in `reverse` mode so nothing in `dashboards/` is removed during a rollback.
- **Clean-up (`--clean-up`) never copies and refuses to run early.** In `runCopyFiles`, if the database still uses `dashboards`, clean-up exits `1` before doing anything. In `_applyTargetSync`, any file in `data-pages/` that differs from `dashboards/` is reported as a problem instead of copied, and `_cleanUpOldFolder` only runs if `allProblems.length === 0` after the visitor check completes.

## 7. Client storage compatibility layers keep browsers and desktop sync working forward and back

This section covers the fourth strand: how client browsers, desktop sync, the rollback patch, and post-release repair SQL handle persisted data written before or after the rename.

### 7.1 Translating legacy localStorage records on read across four client stores

Four browser `localStorage` stores hold serialized records naming dashboards: chat page cards<sup> G1</sup> (`AgentDataPageCardStore`), attached chat context items (`ChatContextTrayStore`), persisted chat threads (`ChatThreadStore`), and unsent case-activity comment drafts (`caseActivityDraftStorage`). Rather than running a startup migration script across every storage key, all four stores pass raw `localStorage` strings through `translateStoredNames` in `shared/models/DataPage/translateStoredNames/translateStoredNames.ts` before `JSON.parse`.

**File: `shared/models/DataPage/translateStoredNames/translateStoredNames.ts`**

```typescript {2-5}
const RENAMED_TEXTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/"gadgetType":"dashboard(_tile)?"/g, '"gadgetType":"data_page$1"'],
  [/@\{dashboard(_tile)?:(?=[0-9a-fA-F-]{36}[/}])/g, "@{data_page$1:"],
  [/"name":"agent-dashboard-block"/g, '"name":"agent-data-page-block"'],
  [/"dashboard(Id|Name)":/g, '"dataPage$1":'],
];

export function translateStoredNames(text: string): string {
  return RENAMED_TEXTS.reduce((translated, [oldText, newText]) => {
    return translated.replace(oldText, newText);
  }, text);
}
```

Patterns containing double quotes cannot match user-typed text inside JSON strings because JSON serialization escapes user quotes with a backslash (`\"`). The inline gadget<sup>G6</sup>-mention pattern (`@{dashboard:<uuid>}` used in persisted chat threads) matches only when immediately followed by a 36-character UUID and `/` or `}`, while serialized comment drafts store RichTextDocument JSON matched by the `"gadgetType"` rule.

`AgentDataPageCardStore` also changes its `localStorage` key prefix from `ava.chat.dashboardCards.<ws>.<user>.<session>` (`OLD_PAGE_CARDS_KEY`) to `ava.chat.dataPageCards.<ws>.<user>.<session>`: `_readRaw` falls back to the old key only when the current key is absent, `_write` saves under the new key and deletes the old key, and `clear` removes both. The other three stores keep their existing key names and translate on read without eagerly rewriting storage.

Two adjacent compatibility guards live beside this module:

- **`shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts`** imports `OLD_SNAPSHOT_FOLDER` (`"dashboards"`) and sweeps both `data-pages/<dataPageId>` and `dashboards/<dataPageId>` across `published` and `published-private` when a workspace is deleted, until the old folder is removed after release.
- **`packages/shared/plugin-manifest/src/PluginManifest/makeComparableAiToolName.ts`** keeps both `add_dashboard_block` and `add_data_page_block` in `RESERVED_AI_TOOL_NAMES` so no plugin can register either name before or after the later tool rename.

### 7.2 Re-keying LocalPublicDataset across Dexie versions 12 and 13, and versions 14 and 15 on rollback

IndexedDB cannot change an object store's primary key in place, and Dexie<sup>G5</sup> cannot delete and recreate the same store inside a single version upgrade. Re-keying `LocalPublicDataset` from `[dashboardId, datasetId]` to `[dataPageId, datasetId]` therefore requires two consecutive versions in `src/db/dexie/dexieVersions/dexieVersions.ts`:

- **Version 12** lists `"LocalPublicDataset"` in `modelsToDelete`, dropping cached public dataset blobs (which are re-downloadable) while preserving `LocalDataset`, `ConsentAuditEntry`, `ClarificationAuditEntry`, `RelationCacheEntry`, and `RelationCachePayload`.
- **Version 13** recreates `LocalPublicDataset` with `primaryKey: ["dataPageId", "datasetId"]` and `columnsToIndex: ["dataPageId"]`.
- **Historical versions that declare `LocalPublicDataset` (`v3`, `v4`, `v5`, `v7`, and `v9` through `v11`; `v6` does not exist and `v8` deletes the store)** retain `LegacyLocalPublicDatasetModel` in `dexieVersions.types.ts` (with runtime keys staying `datasetId` in `v3`-`v7` and `["dashboardId", "datasetId"]` in `v9`-`v11`) so a browser upgrading from an older version replays cleanly through v11 -> v12 -> v13.

Because a browser that has opened version 13 rejects opening an IndexedDB database at version 11 (`VersionError`), rolling back production cannot re-promote the previous deployment or run `git revert`. Instead, `scripts/rename-dashboards-to-data-pages/way-back.patch` patches the reverted pre-rename codebase with:

1. **`publicDatasetRekeyVersions.ts`** registering versions 12 and 13 (matching the renamed release), version 14 (dropping `LocalPublicDataset` again), and version 15 (recreating `LocalPublicDataset` keyed on `[dashboardId, datasetId]`), advancing `CURRENT_AVA_DEXIE_VERSION` to `"v15"`.
2. **`shared/models/Dashboard/newerNames/newerNames.ts`** and reverse read-time translators in all four `localStorage` stores (with `AgentDashboardCardStore` preferring the newer `ava.chat.dataPageCards.*` key over its own older key until the first write).
3. **Cache bumps** (`CACHE_SCHEMA_VERSION = "v14"` in `queryPersister.ts`, `cacheName: "supabase-rest-v3"` in `vite.config.ts`) and `"data_pages"` added to `DEPRECATED_TABLES` in `apps/desktop/sync/syncable-tables.ts` so the desktop SQLite generator parses the forward and restore migrations.

```mermaid
stateDiagram-v2
  [*] --> v11: Pre-rename browser
  v11: v11 LocalPublicDataset<br/>key [dashboardId, datasetId]
  v12: v12 Delete store<br/>(modelsToDelete)
  v13: v13 LocalPublicDataset<br/>key [dataPageId, datasetId]
  v14: v14 Delete store<br/>(way-back.patch)
  v15: v15 LocalPublicDataset<br/>key [dashboardId, datasetId]

  v11 --> v12: Deploy rename release
  v12 --> v13: Same upgrade transaction
  v13 --> v14: Deploy rollback build<br/>with way-back.patch
  v14 --> v15: Same upgrade transaction
```

> *Each direction requires two Dexie<sup>G5</sup> versions because IndexedDB forbids re-keying in place and Dexie forbids dropping and recreating a store within one version.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **LocalPublicDataset** | The IndexedDB object store caching downloaded dataset files for published pages. |
> | **way-back.patch** | Patch applied to a reverted pre-rename build to register versions 14 and 15 so v13 browsers upgrade forward cleanly. |

As `docs/architecture/data-pages-rename-runbook.md` documents under "Going forward again", if production rolls back to v15 and later re-applies the rename, the second forward build cannot copy `publicDatasetRekeyVersions.ts` verbatim (it types against `dashboardId`); it must add v14-v15 typed against `LegacyLocalPublicDatasetModel` plus v16-v17 to re-key back to `dataPageId`.

On the desktop app, `apps/desktop/sync/syncable-tables.ts` moves `data_pages` into `ACTIVE_TABLES` and keeps `dashboards` in `DEPRECATED_TABLES` so the Postgres-to-SQLite generator accepts both pre-rename migrations and `20261230023716_rename_dashboards_to_data_pages.sql` when producing `apps/desktop/migrations/20261230023716_rename_dashboards_to_data_pages.gen.sql`.

### 7.3 Cache rotation, immediate service worker takeover, and post-release stale-tab repair

Three mechanisms prevent stale client state from poisoning the renamed release:

- **Persisted React Query cache (`src/components/providers/AvandarQueryClientProvider/queryPersister/queryPersister.ts`):** `CACHE_SCHEMA_VERSION` bumps from `"v12"` to `"v13"` (and to `"v14"` in `way-back.patch`), invalidating cached query shapes on next boot.
- **Service Worker REST cache and takeover (`vite.config.ts`):** `_buildPwaRuntimeCaching` changes the Supabase REST runtime `cacheName` from `"supabase-rest"` to `"supabase-rest-v2"` (and `"supabase-rest-v3"` in `way-back.patch`) so cached API payloads holding old enum names are never replayed. `_buildPwaPlugin` sets `skipWaiting: true` for this release only, because an older service worker bundle cannot function against the renamed database.
- **Post-release stale-tab<sup>G11</sup> detection and repair (`scripts/rename-dashboards-to-data-pages/old-names-check.sql` and `old-names-update.sql`):** A browser tab that stayed open across cutover can still write old names into five tables (`comments`, `comment_revisions`, `workspace_invites`, `user_nux_progress`, `usage_analytics_events`). `old-names-check.sql` counts matching rows in a read-only transaction. If any count is non-zero, `old-names-update.sql` re-runs the data rewrites idempotently with two safeguards beyond the main migration:
  1. After `ALTER TABLE public.comments DISABLE TRIGGER USER`, it explicitly runs `ALTER TABLE public.comments ENABLE TRIGGER tr__comments__sync_gadget_refs`. A comment inserted by a stale tab<sup> G11</sup> after the database rename skipped gadget<sup>G6</sup>-ref extraction because `"dashboard"` was no longer a valid `gadget_type`; re-enabling only the ref-sync trigger populates `comment_gadget_refs` while keeping edit-history triggers off.
  2. If a stale tab<sup> G11</sup> created a second `user_nux_progress` row under `first_dashboard` while the user also has a `first_data_page` row, `old-names-update.sql` merges both rows into the `first_data_page` row before deleting the `first_dashboard` row: it appends deduplicated `completed_milestones`, picks the highest `status` (`completed` > `dismissed` > all four milestones present -> `completed` > `in_progress` > `not_started`), and ORs `catch_up_suppressed` (the flag that stops a restarted onboarding tutorial from auto-completing milestones from existing workspace records) so restarting a tutorial in an old tab never erases completed steps.

## 8. Edge functions validate invite role overrides before acceptance and preserve the server chat tool name

This section covers the fifth strand: two edge-function safeguards at the server boundary (`supabase/functions/workspaces/` and `supabase/functions/chat/PostChatMessages/`) alongside renaming the `data-pages` edge function route (`supabase/functions/data-pages/DataPagesRoutes/`).

### 8.1 Rejecting invalid invite role overrides before marking the invite accepted

#### The Problem

When a workspace invite carries a `role_overrides` array with an unrecognised or legacy app name (such as `"app": "dashboards"` written by a stale client after the database rename), accepting the invite must neither silently drop that override nor leave the invite stranded in `"accepted"` status without a membership. Running the `workspace_invites` status update concurrently with `makeRoleGroupIdFromAcceptedInvite` in `Promise.all` allows the database update to commit `"accepted"` even when role-group derivation throws.

#### The Solution

`supabase/functions/workspaces/makeRoleGroupIdFromAcceptedInvite/makeRoleGroupIdFromAcceptedInvite.ts` replaces the previous `safeParse`-and-filter transform (`RoleOverridesSchema`) with `InviteRoleOverridesSchema.parse(invite)` (checking every element against `WorkspaceInviteRoleOverrideSchema`, which requires `app: z.enum(Permissions.RestrictableApps)` and `role: z.enum(Constants.public.Enums.role_level)`), so any unknown or legacy entry throws a Zod error naming the invalid field instead of applying a partial subset. `supabase/functions/workspaces/WorkspacesRoutes.ts` awaits `makeRoleGroupIdFromAcceptedInvite` before updating `workspace_invites`, and the unused duplicate helper `getRoleGroupIdFromAcceptedInvite` is removed.

**File: `supabase/functions/workspaces/WorkspacesRoutes.ts`**

```typescript {11-20}
export const WorkspacesRoutes = defineRoutes<WorkspacesAPI>("workspaces", {
  ...
  "/invites/:inviteId/accept": {
    POST: POST({ path: "/invites/:inviteId/accept", ... })
      .action(async ({ pathParams: { inviteId }, body: { userId, workspaceSlug }, supabaseAdminClient }) => {
        const { workspace, user, invite } = await _loadPendingInviteForAccept(
          { supabaseAdminClient, inviteId, userId, workspaceSlug },
        );
        // The role group comes first: an invite whose role cannot be worked
        // out must stay pending, so it can still be accepted later.
        const membershipRoleGroupId = await makeRoleGroupIdFromAcceptedInvite(
          { supabaseAdminClient, workspaceId: workspace.id, invite },
        );
        const { data: updatedInvite } = await supabaseAdminClient
          .from("workspace_invites")
          .update({ invite_status: "accepted", user_id: user.id })
          .eq("id", invite.id)
          .select()
          .single()
          .throwOnError();
        ...
      }),
  },
  ...
});
```

Because `makeRoleGroupIdFromAcceptedInvite` runs first and parses `role_overrides` before inserting any custom role group, an invite carrying `"app": "dashboards"` rejects before any database write runs, leaving the invite `pending` so it can succeed once `old-names-update.sql` repairs the row. `WorkspacesRoutes.oldNames.test.ts` and `makeRoleGroupIdFromAcceptedInvite.oldNames.test.ts` verify this zero-write rejection path directly. The route still performs separate sequential PostgREST writes rather than a single database transaction, so a failure later in `_createMembershipAndProfileForAcceptedInvite` (after `workspace_invites` is marked `accepted`) remains outside the scope of this guard.

### 8.2 Keeping the server chat tool named addDashboardBlock while renaming the data-pages edge route

In `supabase/functions/chat/PostChatMessages/`, the hosted chat assistant's system prompt (`buildSystemPrompts.ts`), OpenRouter tool schema (`makeChatToolConfigFromOptions.ts`), and response parser (`parseOpenRouterResponse.ts`) form one contract with the model: the prompt tells the model to call `addDashboardBlock`, the tool definition registers `function.name: "addDashboardBlock"`, and the parser matches tool calls by that exact name. Renaming only the internal parser or tool definition without shipping a new prompt version would break block generation for active sessions. All three therefore retain `addDashboardBlock` (enforced by `SERVER_CHAT_PATH` in `renameTypeScript.ts`), while internal TypeScript types, file names (`parseDataPageBlock.ts`), and client-side method names use `DataPage`.

Separately, `supabase/functions/data-pages/DataPagesRoutes/DataPagesRoutes.ts` (and `supabase/config.toml`) renames the edge function route prefix from `"dashboards"` to `"data-pages"` and queries `public.data_pages` when validating slug uniqueness. Because `supabase functions deploy` does not remove renamed functions, `docs/architecture/data-pages-rename-runbook.md` includes `supabase functions delete dashboards` after the new website is promoted (and `supabase functions delete data-pages` after rolling back).

## 9. Decisions

- **Hand-write a single-transaction in-place SQL migration instead of generating a schema diff or splitting across multiple migration files.** `supabase db diff` emits `DROP TABLE dashboards` and `CREATE TABLE data_pages`, losing every row, and multiple migration files execute in separate transactions where a mid-sequence failure leaves a half-renamed database. Revisit only if Supabase's diff tooling adds atomic rename detection.
- **Create no backwards-compatibility SQL view named `dashboards`.** A view could alias table reads, but it cannot translate renamed enum values or JSONB keys and would silently mask missed references in application code until the view is dropped. Revisit only if an external read-only consumer cannot migrate during the release window.
- **Drop and recreate the four `data_pages` secondary indexes instead of running `ALTER INDEX ... RENAME`.** The desktop SQLite migration generator translates Postgres migrations directly, and SQLite lacks `ALTER INDEX`. Revisit only if the desktop generator adds `ALTER INDEX RENAME` translation.
- **Re-key IndexedDB `LocalPublicDataset` across two Dexie<sup>G5</sup> versions (`v12` delete, `v13` recreate) and ship `way-back.patch` (`v14`-`v15`) instead of rolling back by re-promoting the previous build.** IndexedDB cannot change a primary key in place and refuses to open a v13 database from a v11 app build, so any rollback after users open the new release requires a build that registers v14 and v15. Revisit only if `LocalPublicDataset` is removed from IndexedDB altogether.
- **Enable `skipWaiting: true` on the service worker for this release only instead of waiting for user reload.** Because the previous frontend build cannot query the renamed database, holding the new service worker waiting protects no savable dashboard work and traps tabs on a broken bundle. Reversed in the next release after production cutover.
- **Keep the server chat's model-facing tool named `addDashboardBlock` instead of renaming it alongside the internal `DataAgentHost.addDataPageBlock` callback.** Prompt instructions, OpenRouter tool definitions, and response parsing must stay aligned with the active prompt version so the model calls a registered tool name. Reversed when the next prompt version rolls out.
- **Validate the entire `role_overrides` list before marking a workspace invite accepted instead of filtering unknown entries or running both queries in parallel.** Dropping an unknown app silently grants the wrong permission level, and parallel execution leaves an invite stuck in `accepted` status without a membership when validation fails. Revisit only if product requirements explicitly allow accepting invites with dropped overrides.

## 10. Deliberately not handled

- **User-visible copy and URLs.** On-screen strings ("Dashboards", "Untitled dashboard"), `/<workspace>/dashboards` and `/public/dashboards` URLs, plain-text `[dashboard]` gadget<sup>G6</sup> links, default `dashboard.pdf` export filenames, and `dashboard-qr-<time>.png` QR downloads stay unchanged until a later user-facing rename.
- **Model-facing chat tool names and prompt tags.** `add_dashboard_block` and its `dashboard` parameter, the server chat tool `addDashboardBlock`, and prompt XML tags `<dashboard_card>` and `<dashboard_maps>` stay unchanged until the next prompt version.
- **Legacy billing column.** `subscriptions.max_dashboards_allowed` stays untouched until the later billing-copy update removes it.
- **Four database error messages.** `shared or public dashboard(s)`, `Publishing a dashboard publicly requires the Dashboards admin role`, `illegal dashboard snapshot transition`, and `dashboard workspace_id cannot be changed` keep "dashboard" and are explicitly allowlisted in `function_bodies.test.sql`.
- **Historical migrations.** Previously applied migrations under `supabase/migrations/` are never edited (only the new rename migration is added; under `supabase/migration-upgrade-tests/`, three retired pre-rename replay tests are removed as noted in §5.3 and `case_app_roles_backfill.prelude.sql` updates its `app_type` fixture value to `'data_pages'`).
- **Raw error text when publishing a dashboard fails to upload a dataset.** Replacing the raw error message displayed by `_notifyUploadFailure` in `dataPagePublishSnapshots.ts` is tracked separately and left unchanged here.
- **Post-cutover cleanup.** Removing `skipWaiting: true` from `vite.config.ts`, deleting `OLD_SNAPSHOT_FOLDER` and `old_snapshot_folder.test.sql`, removing `ava data-pages copy-files` and `scripts/rename-dashboards-to-data-pages/`, and archiving the runbook happen in follow-up releases after production cutover and the one-week storage clean-up window.

## 11. Open questions

This choice is not settled. Merging this change as it is chooses the option marked "No action required".

1. **Should `ava data-pages copy-files` allow production go-live when a published page is missing a storage file that was already absent before the database rename?**
   - **Recommendation:** Keep the pre-change exemption. The post-rename verification exists to prove the rename broke nothing; failing the release gate over a file that was already absent before cutover (including a chart or map added to a published page after its last publish without republishing, which `PublishedPageFiles.getNeededPaths` derives from the page's current `config`) would stall promotion during the 5-to-10-minute interruption. The pre-rename run prints every such file as `Missing before the change, so it does not count:` so the operator can repair or unpublish affected pages beforehand, while any newly missing file, mismatched copy, visitor access failure, or missing file for a newly published revision still exits `1` and blocks promotion.
     - **No action required.** `RunCopyFilesVisitor.checkMissingFiles` (`apps/ava-cli/src/DataPagesCli/CopyFilesCli/runCopyFiles/RunCopyFilesVisitor.ts`) and `CopyFilesCli.ts` already write exact `<bucket>/<pageId>/...` paths to `.temp/data-pages-copy-files/<env>-missing-before-<copy|reverse>.txt` before the database changes, exempt only those exact entries after the rename, and print both exempted and blocking missing files, matching `docs/architecture/data-pages-rename-runbook.md`.
   - **Alternative:** Fail the copy command on every missing expected file with no pre-change exemption, matching the literal "Only if every file passes" bar in `docs/specs/2026-12-25-data-pages-rename-reference.md`. Choosing this removes reliance on keeping the local `.temp/data-pages-copy-files/` file in the same checkout across the pre-rename copy, cutover, and clean-up runs, and makes the day-before run surface every broken page as a blocking error, but means any already-broken or edited-without-republishing page stops website promotion until the operator republishes or unpublishes it.
     - **Required before merging:** The author removes `MissingFilesList`, `_createMissingFilesList`, and the `missingBefore` exemption from `apps/ava-cli/src/DataPagesCli/CopyFilesCli/CopyFilesCli.ts`, `runCopyFiles.ts`, and `RunCopyFilesVisitor.ts` (so every file absent from both folders reports `Missing:` and exits `1`), updates `runCopyFiles.test.ts` and `runCopyFiles.testFixtures.ts`, and removes the pre-change missing-file exemption and manual list-append instructions from `docs/architecture/data-pages-rename-runbook.md`.

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm the rename script is idempotent on `HEAD`. It must print `0 files would change.` and exit `0`:

   ```sh
   node scripts/rename-dashboards-to-data-pages/main.ts --check
   ```

2. Verify mechanical commit `d6c680fe7` in a separate throwaway worktree at `6bfdb9cb3`. Confirm `git diff --cached --stat d6c680fe7` prints nothing:

   ```sh
   pnpm install && node scripts/rename-dashboards-to-data-pages/main.ts && git add -A && git diff --cached --stat d6c680fe7
   ```

3. Confirm `ava supabase status` reports this branch's own local Supabase project, running `ava supabase switch` first if it does not. Then rebuild and seed the local database (standard seed data is enough):

   ```sh
   pnpm db:reset
   ```

4. Confirm the declarative schemas match the applied migrations with zero drift:

   ```sh
   supabase db diff
   ```

5. Run the database verification suite, which executes `function_bodies.test.sql`, `old_snapshot_folder.test.sql`, `storage_published_buckets.test.sql`, `analytics_event_category.test.sql`, `analytics_event_insert_policy.test.sql`, privilege reconciliation, and the four-pass forward-and-back rename replay (`scripts/test-data-page-publishing-migrations.sh`):

   ```sh
   pnpm test:db
   ```

6. Run the targeted unit and integration suites for the rename script, published-file copy CLI, legacy `localStorage` translation, Dexie<sup>G5</sup> v11-to-v13 upgrade, workspace deletion, preserved PDF and QR filenames, plugin tool reservation, and edge functions:

   ```sh
   pnpm vitest run scripts/rename-dashboards-to-data-pages shared/models/DataPage/translateStoredNames shared/workspaces/WorkspaceDeletion src/db/dexie/dexieVersions src/components/ChatPanel/AgentDataPageCardStore src/components/ChatPanel/ChatContextTrayStore src/components/ChatPanel/ChatThreadStore src/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage src/views/DataPagesApp/DataPageEditorView/ExportPdfModal src/views/DataPagesApp/DataPageShareModal/ShareUrlQrModal packages/shared/plugin-manifest/src/PluginManifest/__tests__/PluginManifestSchema.aiTools.test.ts
   ```

   ```sh
   pnpm test:ava-cli
   ```

   ```sh
   pnpm vitest run supabase/functions/workspaces supabase/functions/chat/PostChatMessages supabase/functions/data-pages
   ```

7. Build the local CLI and run `ava data-pages copy-files --dry-run` against the local stack. Confirm it prints `Nothing was changed.` and exits `0`:

   ```sh
   pnpm build:ava-cli && ava data-pages copy-files --dry-run
   ```

8. Start the web app with `pnpm dev`, open the printed URL, and sign in using the seeded account in `seed/SeedData.ts`. Navigate to `/avandar-labs/dashboards` and confirm the URL path and on-screen copy still read "Dashboards" with no console errors during IndexedDB startup.

9. Create a new dashboard (leave its name blank to test the untitled PDF default), publish it publicly from the share dialog, and open the published link in a private window to confirm it loads (and that any added chart or map renders from `data-pages/`). In the share dialog, click **Show QR code** and then **Download PNG** and confirm the downloaded file starts with `dashboard-qr-`. Export the untitled dashboard to PDF and confirm the default filename is `dashboard.pdf`.

10. Run one targeted E2E spec covering published data pages<sup> G4</sup> and storage buckets (never run the full E2E suite):

    ```sh
    pnpm test:e2e data-page-public-link-data.spec.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Chat page card | A card shown in the chat sidebar that previews a dashboard block<sup> G3</sup> proposed or added by the assistant. Its confirmation state (`confirmed`, `cancelled`, or `failed`) is saved in browser `localStorage` under `AgentDataPageCardStore`. |
| **G2** Chat page-context | The structured summary of the screen a user currently has open, sent alongside a chat message so the assistant knows which dashboard or dataset the user is referring to. |
| **G3** Dashboard block | A single visual or text element placed on a dashboard, such as a chart (`DataViz`), saved map (`Map`), or heading. |
| **G4** Data page | The new internal name for a dashboard across code, database tables (`data_pages`), edge functions, and storage folders (`data-pages/`). User-visible labels and URLs keep saying "dashboard" until a later release. |
| **G5** Dexie | The browser IndexedDB wrapper library that manages Avandar's client-side offline database and runs numbered schema version upgrades on page load. |
| **G6** Gadget | An inline interactive reference chip embedded inside a rich-text comment or document that links to a workspace resource such as a dataset, map, dashboard, or dashboard tile. Stored in comment JSON with a `gadgetType` field and indexed in `comment_gadget_refs`. |
| **G7** Lingui | The localization library used to mark user-visible strings (`t`, `msg`, `Trans`) for translation. The rename script skips Lingui-marked text so on-screen copy stays unchanged. |
| **G8** Published page snapshot | The exported dataset parquet files and saved map JSON files stored in the `published` (public) or `published-private` (workspace) storage buckets so a published dashboard renders without running live queries against private tables. |
| **G9** Role override | A per-app permission entry inside a workspace invite's `role_overrides` array that grants an invited user a different role on a specific app (such as `data_pages`) than their default workspace role. |
| **G10** Staged transition | An in-progress publish, publish abort (`abort_publish`), unpublish, or delete operation recorded in a page's `snapshot_transition_kind` column while its storage files are being uploaded or removed. |
| **G11** Stale tab (stale-tab) | A browser tab that stayed open from before the rename cutover and continues sending requests or writing database rows using pre-rename `dashboard` identifiers until it reloads. |

</small>
