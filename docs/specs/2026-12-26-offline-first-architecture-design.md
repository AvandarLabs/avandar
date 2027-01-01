# Offline by default in Avandar

**Approved on 26 December 2026.** The parts marked PX were added on 29 December 2026 and approved on the owner's behalf, not by the owner. See [Made for the owner](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#made-for-the-owner). This design takes decisions D1, D2, D3, D5, D6 and D7 from the [desktop roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md) as requirements. Desktop version 0.0.0 has no installed data, so nothing here is kept for backward compatibility on the desktop. The web app must keep working as it does today. Data Pages uses this layer in a [separate follow-up](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#working-beside-data-pages) after T32 and before T33 (D7). Its plan is approved on the owner's behalf.

## Decision

**The normal way to build a feature is the offline way.** A developer defines a model, its parsers and its client, as today. The desktop can then read it, edit it, restart and sync it. Feature code never picks a backend, keeps a cache, writes to a queue, retries, or registers a table for sync. An operation the layer cannot account for fails the build.

Publish this as `@avandar/sync` in `packages/shared/sync`. It has three parts that ship as one version:

| Part | What it does |
| --- | --- |
| TypeScript binding | Connects Avandar models, clients and query hooks to the layer. The web and the desktop use the same binding. |
| Rust core | Runs inside the desktop app. It is the only owner of the local database, the queue and the sync loop. |
| Postgres kit | Two functions, `sync_pull` and `sync_apply`, and a few small tables. Both functions run with the rights of the person who calls them. |

```text
Screen, form, import or chat tool
              |
   Ava model + parsers + client + query hooks
              |
         @avandar/sync
       |                |
  web: call now     desktop: Rust core
       |            |  save on disk first, then queue
       |            |  SQLite + files
       |            |  send and pull when connected
       |                |
   sync_apply      sync_apply, sync_pull
              |
   Postgres with today's row policies, triggers and procedures
```

Three ideas carry the design:

1. **Save on this computer first.** The edit, the visible result and the queue entry are one local transaction. If the app says it is saved, it survives a crash.
2. **Ask the server what this person may see, and compare.** Every pull compares what the computer has with what the server's own row policies show now. Deletions, new shares and withdrawn shares all appear in the same comparison. No second set of permission rules exists.
3. **Send edits with the values the person saw.** The server compares those with the values that are there now. If someone else changed the same field, the later edit wins and the other version is kept and shown.

Actions that reach other people or cost money are different. They can be prepared offline, but they run only after a connection returns and the person confirms them. See [actions](#actions-that-reach-other-people-or-cost-money).

| To understand | Start here |
| --- | --- |
| What a developer writes | [What a developer writes](#what-a-developer-writes) and [worked examples](#worked-examples) |
| What happens after Save | [Saving](#saving-on-this-computer), [sending](#sending-an-edit) and [pulling](#pulling-what-this-person-may-see) |
| What people can see or change | [Access](#access-and-what-stays-on-the-computer), [conflicts](#conflicts-both-versions-are-kept) and [actions](#actions-that-reach-other-people-or-cost-money) |
| How the work is split | [Milestones](#milestones) |
| What was decided and rejected | [Alternatives](#alternatives) and [decisions](#risks-and-decisions) |

### Goals and limits

- Everything that can work without a connection does. That includes new records that refer to each other, analysis of data stored on the computer, and preparing sharing, invitations, roles and billing changes. A workspace the person has opened works offline in full, including screens they never visited.
- The later change to reach the server wins. The other version is kept and shown to the people involved. Existing stricter rules stay, such as a save that must fail if the record changed.
- Never lose an edit in silence. Never say something happened when it did not. Never turn a prepared permission change into access. Never upload an original source file.
- A disconnected computer cannot learn that access was withdrawn, read data it never received, know today's price or send a message. The app says which of these it is waiting for.
- Not included: live co-editing, syncing between computers without the server, a new offline promise for the web, automatic merging of two edits to one value (AVA-987), moving data from the Electrobun app, and background work while the app is closed.

## What was checked

### Code at the start of the migration

| Checked in this branch | What it means |
| --- | --- |
| [Models](../../packages/shared/models/src/Model/Model.ts), [modules](../../packages/shared/modules/src/index.ts), [parsers](../../packages/shared/clients/src/makeParserRegistry/makeParserRegistry.ts) and [CRUD methods](../../packages/shared/clients/src/ModelCrudClient/createModelCrudMethods.ts) already define names, keys, conversions and paging | Keep them. They are enough to sync a standard model with no extra code. |
| [createRdbCrudClient](../../shared/RdbCrudClient/createRdbCrudClient.ts) switches only the eight CRUD calls by platform. Custom `queries` and `mutations` get a raw Supabase client | This is where the current boundary leaks. 23 of the 40 clients built with it have no custom methods. The other 17 need the custom forms below. |
| Every key in a table that would sync is a UUID. Column defaults that call a function use only a new UUID, the current time or the current user | The computer can create every id itself. No temporary ids and no id translation are needed. |
| Nearly every place that updates or deletes a record has that record in scope | An edit can name the record it changes. That is all conflict detection needs. |
| TanStack Query replaces changed objects with new copies after a background refresh ([structural sharing](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations)) | A hidden version attached to an object in memory would be lost. Compare plain values instead. |
| The [local baseline](../../apps/desktop/migrations/README.md) is generated from the Postgres schema. The [table list](../../apps/desktop/sync/syncable-tables.ts) is kept by hand and leaves out comments, maps, roles and invitations | Keep the generator. Replace the list with one built from the clients that exist. Check the two timestamped crosswalk files beside the baseline when regenerating the membership index. |
| [SyncEngine](../../shared/platform/types/SyncEngine.types.ts) only declares methods. The [Tauri app](../../apps/desktop/src-tauri/src) contains trials | There is no working engine to preserve. |

### The server approach

A throwaway proof ran the two server functions on Postgres 15 with the 60 tables and 166 row policies in the schema at the time. Repeat the role comparisons on the current policies, including crosswalks. The data was one workspace with 20 people, 1,000 datasets, 40,000 dataset columns and 60,000 people in cases. These are local measurements on one Mac, not capacity claims. Milestone S02 turns them into tests.

| Question | Result |
| --- | --- |
| Can the caller's own policies drive the pull? | Yes. 60,152 rows arrived in 13 requests and matched what the server showed that person. |
| What does "nothing changed" cost? | One request and a 275 byte answer, about 0.3 seconds with test overhead. |
| Are sharing changes caught? | Yes. An old record that was newly shared, a withdrawn share, an edit and a deletion all arrived in 2 requests. |
| Does it settle while others write? | Yes. Three people pulled during 729 writes. No pull needed more than 6 requests, and all three matched the server at rest. |
| Is a repeated send safe? | Yes. The same edit sent twice, and five copies sent at once, made one record. Each copy got the same answer. |
| Do row triggers see the real caller? | Yes. A trigger that depends on the caller's role refused an edit the same way through `sync_apply` and directly. |
| What is slow? | Policies that call a function for each row. Comparing 40,000 dataset columns took 0.5 to 3.1 seconds. With the policy written as one set test on the datasets the person can see, it took 0.06 to 0.18 seconds. The database stops a signed-in person's statement after 8 seconds, so S04 rewrites those policies. |

That proof did not cover the REST layer, a real network, SQLite, the Rust core or the billing and email providers. S01 exercises Rust and SQLite with a local Postgres connection for comments. S02 checks the public functions through REST.

## Boundaries

| Part | Owns | Must not |
| --- | --- | --- |
| Feature code | Models, parsers, clients, screens, validation and text | Import Supabase, storage, Dexie, SQLite or Tauri |
| TypeScript binding | Turning calls into operations, typed errors, query refresh, pending state | Name an Avandar table, read the environment, import React outside its hooks entry |
| Rust core | Local transactions, the queue, sending, pulling, conflicts on arrival, purging | Know any business rule or any model by name. It reads a generated catalog. |
| Desktop shell | The window, the session, secrets, network requests, private folders | Decide what syncs, when to retry or what a person may see |
| Postgres kit | Comparing visible rows, applying edits once, keeping replaced versions | Run with more rights than the caller |
| Existing server code | Row policies, triggers, procedures, email, billing, jobs | Trust a value only because the desktop sent it |

**Why Rust owns the queue.** The window can reload or close at any moment. If TypeScript owned the queue, each save would need a transaction held open between the window and the native side, and two places could retry one request. One owner avoids both. The parsers stay in TypeScript, and shared test data checks that both sides encode values the same way.

**Why the server functions need no table list of their own.** `sync_pull` and `sync_apply` run as the signed-in person. They can read and change only what that person can already read and change through the project's REST interface. Row policies, column grants and triggers apply unchanged.

### What the desktop shell must supply

The core defines six small ports. The [desktop design](2026-08-11-tauri-desktop-migration-design.md) implements them. The milestones refer to them by these names.

| Port | What the core needs |
| --- | --- |
| **Host** | Run the core inside the app. Let only the main window call its typed operations and receive its events: read, submit, observe, status, list operations, resolve, refresh, and remove a workspace from this computer. The window never sends SQL, a file path, or anything the catalog does not describe. |
| **Session** | Authenticated requests to the project, with no token in the window. States: signed out, refreshing, online, offline with a known person. Refresh the session at start, on wake and on reconnect, even if the old token still has time left, and report a rejected session apart from a failed connection. Say whether a failed request was never sent or has an unknown result. |
| **Profile** | One private folder per project and person, locked by one process. Open, lock, close and delete it. Keep it out of backups and search indexing where the system allows. |
| **Files** | Write to a private temporary file, check length and digest, flush, and publish it under a permanent name in one step. Upload and download in pieces that can resume. Report free space. |
| **Signals** | Start, foreground, wake, network change, before close, before update. |
| **Local data engine** | Import a file to Parquet and query complete local files. The desktop design owns DuckDB. This layer only says which files are complete and allowed. |

**Local work continues during a request.** Prepare a pull or claim a send while holding the core lock. Finish the transaction and release the lock before contacting the server. Pulls and sends still take turns within a workspace, in the [order of a sync](#pulling-what-this-person-may-see). Take the lock again before applying a reply. Apply it only if the same person is still signed in, the workspace it was for is still on this computer and no newer request has replaced it. Renewing the session does not make a reply stale. A dropped send reply is an unknown result, so the same bytes are sent again. Install a complete pull underneath any edits made while it was in flight. A newly saved edit does not invalidate the pull.

Until a client has moved to the binding, the desktop may send its old calls through the shell's checked transport as **online only** calls with a clear offline message. The list of these calls is checked in and may only get shorter. A call that has moved cannot use the old route.

## What a developer writes

Names below are proposed. Existing names keep their meaning.

### The usual case: nothing new

```ts
export const ChartLabelClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "ChartLabel",
    tableName: "chart_labels",
    dbTablePrimaryKey: "id",
    parsers: ChartLabelParsers,
  }),
);

await ChartLabelClient.insert({ data: { dashboardId, text: "North" } });
await ChartLabelClient.update({ from: label, data: { text: "South" } });
await ChartLabelClient.delete({ from: label });
```

**One change to the CRUD calls: an edit names the record it changes.** `update({ id, data })` becomes `update({ from: record, data })`, and delete works the same way. The compiler requires it. The binding takes the changed fields from `from`, runs them through the same update parser as `data`, and sends both. Plain values survive a copy, a cache refresh, a saved draft and a restart. For a save that must fail if anything changed, pass `onlyIfUnchanged: true`. It sends every field this version of the app knows, and the server compares exactly those. A column added later does not refuse a save that was already waiting. This keeps the [dashboard](../../src/clients/dashboards/updateDashboardRowIfUnchanged.ts) and [map](../../src/clients/maps/AvaMapClient/AvaMapClient.ts) rules.

Return types stay as they are today. A read that cannot be answered throws a typed reason: not downloaded yet, needs a connection, or locked. One boundary around the [signed-in routes](../../src/routes/_auth/route.tsx) shows it, so a missing answer never looks like an empty list.

### The other cases

| Need | What the developer writes | What the layer does |
| --- | --- | --- |
| Combine several reads | A TypeScript function over existing clients | Nothing extra. Each read is already local. |
| Related records | `include: { profile: true, roles: true }`, by foreign keys the schema already has | One join on the web, one SQLite join on the desktop |
| Save several records at once | `saveTogether([...])` with ordinary inserts, updates and deletes | One local transaction and one server transaction, with no stored procedure |
| A stored procedure | A **command**: input schema, procedure name, and a `preview` that lists the row changes the person should see at once | Saves and shows the preview, queues the call, then replaces the preview with the server's rows |
| An answer only the server can work out | A database view with a key when it is a list. A **server answer** when it takes parameters. | Syncs a view like a read-only table. Keeps the last server answer and shows its age. |
| Data for this computer only | `createLocalCrudClient`, with the same model and parsers | Profile database on the desktop, Dexie on the web. Never sent. |
| A file that belongs to a record | A file field on the model | Stores it, sends it when allowed, and holds back edits that need it |
| An action that reaches people or costs money | A command with `confirm` and a function that describes the change | Saves it as prepared, then asks once connected |
| Something that cannot work offline | A **live** call with a reason | Shows that reason when there is no connection |

```ts
export const saveCrosswalk = defineCommand({
  id: "crosswalks.save",
  input: SaveCrosswalkInput,
  procedure: "rpc_crosswalks__save",
  // Compare only the rows this person could see when editing.
  preview: ({ input, from }) => replaceRows(from, input),
  confirm: "no",
});

export const inviteMember = defineCommand({
  id: "workspaces.invite",
  input: InviteMemberInput,
  route: "workspaces/:workspaceId/invite",
  preview: "none",
  confirm: describeInvitation,
});
```

**A preview is not a second implementation of the procedure.** It lists the rows the person edited, in the shape the screen already has. The server procedure stays the only authority for hidden members, audit records and rules. A command must have a preview or say `preview: "none"`, and the type requires one of the two. A test runs each command locally and on the server with the same input and compares the fields the preview promised. If a preview is wrong, the person briefly sees the wrong value until the next pull. The server's data is not affected.

**The layer finds clients by itself.** A build step imports the client modules, collects what they registered, and joins it with facts from the Postgres schema: keys, foreign keys, defaults, delete rules, column types and what a signed-in person may write. The result is one generated catalog. A table syncs because a client uses it. The columns are the ones in the model's read schema. A table or column that must never reach a computer is marked `serverOnly` with a reason, for example a secret or licensed data. No other list is kept by hand.

**Tables that decide access are the one special group.** Shares, memberships, roles, groups, invitations and subscriptions can only change through commands. The type of their clients has no insert, update or delete. The list sits beside the [permission helpers](../architecture/permissions-architecture.md). A test reads those helpers and fails if one uses a table that is not listed.

## What works offline

| Kind of work | Without a connection | When the connection returns |
| --- | --- | --- |
| Read, filter, sort, count, page, join | From the local database, with pending edits included | Pulled changes refresh the screens that use them |
| Create, edit, delete, bulk change | Saved at once, with ids made on the computer | Sent in order, each applied once |
| Procedures that save a document, such as a crosswalk or a dictionary | Preview shown, input saved | The original procedure runs |
| Import a file, analyze it, build charts and maps from it | Works in full on this computer | Details sync. The data uploads only if the person chose that. |
| Comments, reactions, activity | New comments show as waiting. The activity feed shows what was pulled. | The server writes the audit events |
| Create a workspace | Works, with the free plan's limits | The server checks the address. If it is taken, the person picks another. |
| Share, invite, change roles, transfer, publish, buy seats, change plan | Prepared and listed. Nothing changes for anyone. | The app shows the change as it stands now and waits for a yes |
| Stop sharing, make private, cancel an invitation, remove a member | Saved, with a note that others may still have access until it is sent | Runs by itself |
| Server jobs, such as finding locations or a remote import | The request is saved. Past results stay available. | Starts under the usual rules. Asks first if it uses a paid allowance. |
| Answers only the server has, such as catalog search | Last answer with its age, or a clear message | Fresh answer |
| Chat history, pending cards and consent decisions | Kept for the current person, workspace and chat. Local answers can use the available data. Existing embedded maps still open | No chat is sent automatically. Finding or adding a saved map through chat requires a fresh access check online |
| Live only: first sign-in, connecting an outside account, current remote rows, cloud AI chat, card entry, downloading an AI model or a map area for the first time | A clear message. Drafts are kept. | The person starts it. Nothing private is sent on its own. |

## Saving on this computer

Each workspace has its own folder with one SQLite file and its data files. One more SQLite file holds account data: the person's profile, the list of their workspaces and records for this computer only. A few core tables sit next to the generated ones:

| Core table | Holds |
| --- | --- |
| `operations` | Each edit: its id, the exact request, its place in line, its state, attempts and the last error |
| `operation_keys` | Which records each operation creates, changes or refers to |
| `base_rows` | The server's copy of a record, only while that record has unsent edits |
| `answers` | Saved server answers with their age |
| `files` | Local files, their owner, digest, transfer progress and whether the server has them |
| `state` | Last completed pull, contract version, last access check |

**Save is one transaction.** The core checks the input against the catalog: types, required fields, known references and writable columns. Then it updates the tables the screens read, stores the server's copy in `base_rows` if there is none yet, and adds the operation. It reports success only after SQLite has flushed the commit to disk (write-ahead log, full synchronous mode). If that fails, nothing was saved and the person is told. A file is written and flushed before the record that points to it.

**One id per intention.** A form gets its operation id before the first attempt and keeps it until it succeeds. A saved draft stores the id with it. Sending the same id again returns what already happened, so a double click, a lost reply or a reload cannot create two comments. Two comments with the same text have two ids and are both kept.

**The computer never guesses.** Values only the server can know, such as audit fields or a unique number, stay empty and are shown as waiting. Rules that only Postgres has, such as triggers and checks, are checked there.

## Sending an edit

**One line per workspace, in the order things were saved.** Operations are sent one at a time. Account data has its own line. Two things let a later operation pass an earlier one: the earlier one was refused, or it is waiting for a file to upload. Then a later operation waits only if it uses a record the earlier one creates, or, for an upload, changes. The core finds this from `operation_keys` and the foreign keys. An operation can only wait for an earlier one, so there are no cycles and no dependency graph to manage. A large upload never holds up a comment.

| State | What the person sees | What happens next |
| --- | --- | --- |
| Waiting | Saved on this computer | Sent when its turn comes |
| Sending | Saved on this computer | If no answer arrives, the same bytes are sent again |
| Accepted | Nothing special | Leaves the list after the next pull |
| Refused | What failed, why and how to correct it. Copy is available only with proof of deletion. | The shared view goes back to the server's values. The person's text is kept subject to the access rules. |
| Blocked | Which refused item it depends on | Continues when that item is fixed, or is discarded with it |
| Prepared | Waiting for you to confirm | See [actions](#actions-that-reach-other-people-or-cost-money) |

`sync_apply` does the following in one transaction, as the signed-in person:

1. **Claim the id.** Insert `(person, operation id, request digest)` under a unique key. If the id was used before with the same request, return the stored answer. Only the answer "deleted" is checked again, because it depends on [proof](#proof-of-deletion-px5) that this person may still have. Without it, the repeat says that the record is unavailable. The check stores nothing. A second copy sent at the same moment waits for the first. It then gets the same answer, either at once or after a temporary error that stores nothing, when it is sent again. The same id with a different request is an error.
2. **Compare.** Lock each record that will change. The whole operation works from the data as it was when it started. If someone else changes one of those records in the meantime, or adds or changes a record that a delete would remove with its parent, the operation stops with a temporary error and stores nothing. Compare the fields being changed with the values the person saw. Keep any value that is about to be replaced, as described in [conflicts](#conflicts-both-versions-are-kept).
3. **Apply.** Run the row changes, or call the named procedure with its typed input. Policies, triggers and checks run as for any other caller. A change that reaches no row is a refusal, never a success, with one exception: deleting a record that is already deleted counts as done if there is proof of deletion for this person. An upsert whose unique key now belongs to another record is a refusal too.
4. **Answer.** Store and return `accepted`, or `refused` with a safe reason. An accepted reply also carries the rows as they are now, read with the caller's rights, so web calls return what they return today. A refusal undoes every change in the operation. For a missing record it says "deleted" only with [proof of deletion](#proof-of-deletion-px5). Otherwise it says that the record is unavailable. Both answers name the change that was refused. Problems that will pass, such as a lock timeout or another save at the same moment, store nothing, and the core sends the same request again.

The stored answers hold no content and are kept as long as the account exists, so a repeat is safe years later. `sync_apply` can call only procedures the person could already call.

**An edit computed from other records lists them.** A combined dataset is built from a crosswalk, its members and their files. Such an operation sends the records it used in `requires`. If one has changed, the server refuses it, and the app computes it again from current data. Out of date output is never installed.

**Retry** covers timeouts, rate limits and server errors, with a random wait that grows from one second to five minutes, or longer if the server asks. It pauses while there is no session, no space or a required update. After several failures the item is shown as a problem, but it is never dropped.

**What the person can do.** Distinguish a failed save on this computer from a saved edit waiting for the server. If the server's answer is missing, say the change is unconfirmed. The core can repeat the same request under its original id. Offer a retry control only when a repeat can safely succeed and no visible control already does it. Offer a verified one-click correction when possible. Keep editing, copying and discarding separate, with the existing access and confirmation rules.

**Undo before sending** removes the operation and shows what depends on it first. Once a request has left, the app waits for its answer. Changing it afterwards is a new edit.

## Pulling what this person may see

```text
every sync:
  refresh the session, check the list of workspaces
  -> if one request has an unknown result, send the same bytes again until it is known
  -> pull
  -> send waiting operations in order
  -> pull again if anything was sent
```

**A pull is a comparison.** The computer groups its rows by a hash of their key, up to 256 groups per table, and sends one digest per group. The server computes the same digests over the rows this person can see now. For groups that differ, the computer sends each key with its version. The server answers with changed rows, keys that are gone and whether more is waiting. The version is `xmin`, the transaction number Postgres already stores on each row, so no table needs a new column or trigger. A view has no such number, so its version is a digest of the row.

This one method covers everything a change feed tends to miss: rows deleted, old rows newly shared, access withdrawn, and transactions that finished late. Nothing has to be remembered on the server between requests, so there are no cursors, leftover copies or expiry jobs.

- **One consistent picture.** `sync_pull` is a read-only function marked `STABLE`, so all of its queries [see one snapshot](https://www.postgresql.org/docs/15/xfunc-volatility.html). The computer collects rows to one side and switches to them in a single transaction once an answer says nothing is missing. The result is exactly what the server showed in that last answer. After three rounds the computer sends every key of a busy table, so the comparison finishes even while others keep writing.
- **Pending edits stay on top.** The switch updates `base_rows`, then applies waiting operations again in order. An accepted edit stays visible until the next pull, which always starts after it was accepted. No pull is installed while a request has an unknown result, so an edit is never shown twice or lost between the two.
- **Row policies decide for children too.** A child row is pulled exactly when an ordinary read returns it in the same snapshot. Most children follow their parent, so a hidden parent hides them. A few can be read on their own, such as the code list of a linked dataset, and arrive without the parent.
- **Each table has one scope.** A required `workspace_id` places a row in its workspace. A table without one follows its single required, cascading foreign key to a table that has it. The list of workspaces and the shared data catalog belong to the account, and their clients say so. A view has a `workspace_id` or belongs to the account. The server checks the scope against the real columns and foreign keys. It can only narrow what the person may already read.
- **What is pulled.** The account data and the list of workspaces first. Then every workspace the person has opened on this computer, in full. It stays in sync until they choose **Remove from this computer**. Permitted cloud data files follow in the background, within the person's limits for space and connection.
- **First time.** Until a table's first pull has finished, reads from it say **Not downloaded yet**. They never return an empty list.
- **When.** At start, foreground, wake and reconnect, after sending, on request, and once a minute while the window is in use. A live notification from Supabase could be added later as a hint to pull sooner. It would never carry data.

Transaction numbers are 32 bits. A wrong match needs a row to be rewritten exactly one full cycle, about four billion transactions, after the version the computer holds. A server restored to an earlier moment could use a number twice, so the kit stores one server id. After a restore the owner changes it, and every computer downloads its data again.

## Access and what stays on the computer

**A disconnected copy can only reflect the last check.** The promise is: nothing beyond what the server last allowed, no extra access from local changes, and a fresh check by the server for everything that is sent. Taking back data that was already delivered to a disconnected computer is not physically possible.

- **The server filters.** Only rows and columns this person can read leave the server. For [crosswalks](#crosswalks-with-limited-access), layout visibility depends on the datasets in that layout. The desktop never downloads more and hides it.
- **No copy of the permission rules.** Row policies decide what is on the computer. Whether a button is enabled comes from the same checks as today, over synced rows and saved answers. A list such as "my role on each resource" is a view, so it syncs like a table. Recheck access before sending. If access changed, follow the [rules for missing records](#proof-of-deletion-px5). A saved answer cannot grant new access.
- **A prepared access change never changes local access.** It appears in the list of prepared actions and next to the current state, not in the tables that decide access.
- **A time limit.** After a completed check, the workspace opens without a connection for 7 days (O1). Then the app keeps the data and the unsent work, and asks for a connection. An end date the server already sent, such as the end of a plan, still applies. The clock used is the later of the system clock and the latest time the app has ever seen. If the system clock goes back, the app asks for an online check. An administrator of the computer can defeat this, and it does not claim otherwise. A limit set by a workspace admin, or per person, is later work (AVA-989). The limit is one stored value, so adding that needs no redesign.
- **Checks come first.** At start, wake and reconnect the core refreshes the session before it pulls or sends. A session that was ended on the server cannot be refreshed, so an old token that has not expired yet is not enough. A rejected session locks the app. A failed connection does not.
- **Losing a workspace.** When a workspace is no longer in the list, the app closes it at once, records that it must be deleted, and deletes its folder. That removes the database, files, temporary data and upgrade copy together. If the app stops halfway, it finishes before it opens anything.
- **Losing one record.** The pull removes every row an ordinary read no longer returns: the record, the children hidden with it and anything the person could read only through it. Their files, saved answers and kept versions go too. A child the person may still read stays, as on the web. Unsent edits to a removed record are hidden until the server says what happened. Only [proof of deletion](#proof-of-deletion-px5) lets the person keep their text and save it as a copy. If the server answers that the record is unavailable, remove the edits too. A refusal for any other reason keeps them. A failed request leaves them hidden and intact. SQLite overwrites deleted content (`secure_delete`) and the write-ahead log is emptied afterwards. The person sees how many items were removed, not what they were. The app does not promise to defeat forensic tools, system backups or files the person exported.
- **Signing out.** The app warns about unsent work and offers to cancel, to keep it locked for the same person, or to discard it. Kept work never runs for another person. Discarding the only copy of a file needs a separate yes.
- **Secrets stay out.** No token, signed link, provider credential, card data or server-only value enters the catalog, the local database, logs or crash reports. Logs carry ids and error codes, not the person's data.
- **Said up front.** Before the first sync the app explains that the workspace will be stored on this computer, and that anyone who can use this computer account can read it.

## Conflicts: both versions are kept

**What counts as a conflict.** The server compares only the fields being changed. A conflict exists when the value there now is neither the value the person saw nor the value they are setting. Two people who change different fields of one record do not conflict.

**What happens.** The later edit to reach the server wins (D6). The replaced value goes into `sync_replaced_versions` in the same transaction, with the record, the field, the operation and the two people. `sync_apply` notes who last wrote each field, so the right person is told.

| Case | Result |
| --- | --- |
| A web edit lands first, then an older offline edit to the same field arrives | The offline value wins. The web value is kept and shown. |
| The same, but the offline edit changed another field | Both apply. No conflict. |
| Offline: rename, then a new description. Meanwhile the web changed the description | The web description is kept, even though the rename was accepted in between, because values are compared and not versions. |
| Two people edit offline and reconnect | The second to arrive wins. If both changed the same field, the first value is kept. |
| A delete arrives after someone else's newer edit | The delete wins. The record and the rows of its child tables are kept together. A delete from a computer carries a digest of the keys and change times in each child table, so an added, removed or edited child counts as a change and a new column does not. In a table without change times, only added and removed children count. A web delete reaches the server at once and carries no digests. It notices changes to the record itself, and removes children as before. |
| An edit arrives for a record that was deleted | Refused. With proof of deletion, the text is kept with **Save as a copy**. The copy gets a new id and no old shares, links or publication. From a save of several records, it covers only those proved deleted. |
| Prices, seats, permissions, uniqueness, `onlyIfUnchanged` | The rule wins. The edit is refused and kept on the computer. |

**Who can see a kept version.** The person whose value was replaced and the person who replaced it, while they can still read the record (O4). If the record was deleted, the server checks before deletion that the earlier writer could still read it. Child records are kept separately for each person who last wrote a value in them. S02 supplies the [private access check](#proof-of-deletion-px5).

**Restoring** is a normal new edit, with all normal checks. Nothing restores sharing, publication or payment.

**How long they stay.** Until one of the two people reviews it, then 30 more days (O3). A required deletion of content always comes first. Kept versions go with their workspace. Deleting a comment also deletes its kept versions.

**Kept versions are an ordinary synced table**, so they appear on the web and on every computer through the same pull. This is why web edits must go through `sync_apply` too. Without it, a web edit could replace an offline one and nobody would know. The web calls it directly, has no queue, and throws the same errors as today. If another save got in the way, it first repeats the same request a few times, for a second or two at most.

Merging two edits to one value is a later question (AVA-987). Keeping both versions means it can be added without changing how data is stored.

### Proof of deletion (PX5)

A missing row can mean that access ended. Only report a deletion when the
server can prove it to this person.

- **One rule per resource.** Factor the app's existing read rules into private
  functions that take a person. Today's caller helpers pass the signed-in
  person. Test identical access for every role and coverage for every synced
  table. An unknown table gives no access. Leave `sync_apply` and `sync_pull`
  running with the caller's rights. The app supplies these functions and stores the evidence. The kit calls them through a fixed interface and names no Avandar table, role or function. Another project supplies its own (S22).
- **Before removal.** Within the delete transaction, only someone allowed to
  delete this record may check whether its recorded previous writer could
  read it. Check just that writer before any row disappears. Do this for
  deletes through `sync_apply`, their cascades and procedures that delete
  synced records for a person. Skip internal delete-and-rewrite steps.
- **Evidence.** Keep record, parent and workspace IDs, time, owner ID, public and restricted flags and grants as IDs and roles. For access that comes from a role, keep the workspace owner's ID and the roles of each role group, once per deletion. Never keep a list of the people who had access. Keep no names or content.
  A child follows its parent or the parent's evidence. Keep the facts for
  the life of the workspace. Required erasure removes them along with any
  kept version and any option to copy.
- **Only an answer.** The private schema exposes no evidence to the REST
  interface. Nobody can list or read it. Only a refusal can say that the
  record was deleted and the caller could read it. Two things must hold. The stored facts show that this person could read the record when it was deleted. They are still a member, and today's roles and groups would allow it. If access came from a role and their own role changed since, the past cannot be shown, and the record is unavailable. Losing access
  later hides kept versions too. Without proof, say the record is unavailable,
  offer no copy and report the count of removed items. A temporary failure
  decides nothing.

## Actions that reach other people or cost money

**Prepared offline, confirmed online (O2).** The computer saves what the person wants. After it reconnects and pulls, the app shows each prepared action as it stands now and waits for a yes. On yes, it runs the normal online command as the signed-in person. When the app is already online, pressing the button is the yes, as on the web today.

| Action | Offline | After reconnecting |
| --- | --- | --- |
| Give or widen access, change a role, transfer ownership | Prepared | Shows who gains what, from current data. Waits for a yes. |
| Invite someone | Prepared, with the address, role and groups | Shows current role, groups and seats. Waits for a yes. |
| Buy seats, change plan | Prepared, with the last known price and its age | Shows the current price. Waits for a yes. Payment happens at the provider. |
| Publish a dashboard | Prepared, with the dashboard version and the data it needs | Shows what will be public. Waits for a yes, and for any file it needs. |
| Stop sharing, make private, cancel an invitation, remove a member | Saved, and sent by itself | Nothing to confirm. Removing someone who owns things includes a transfer, so that part asks. |

**Every such command is safe to repeat.** It names an end state, not a step: "11 seats, and I saw 10", never "one more seat". An invitation has an id made on the computer. The server refuses if the current state is not the one the person was shown, and the app shows it again. So a lost answer is settled by sending the same request again.

**A newer choice replaces an older one.** Prepared access changes are stored per resource and person as the wanted end state. If someone prepares a share and then makes the item private, the share is gone before anything is sent.

**Email has its own state.** The invitation row says whether the email is waiting, sent or failed. The mail provider keeps an [idempotency key for 24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys), so a repeat within that time sends one email. If the result is still unknown after that, the app says so and asks. It never sends again by itself.

**Words match facts.** The app says "Prepared", "Waiting for you", "Sent" or "Could not send". It says "Shared", "Paid" or "Published" only after the server has answered.

These commands use today's server code. This layer adds no outbox, no second set of billing states and no worker that acts for a person who is away. Existing jobs keep the [job server](../architecture/job-server-architecture.md). What a role gives to someone who accepts an invitation later is today's product rule and does not change here.

## Files and analytical data

**Files never change. A new version is a new file.** A record points to its current version. Replacing data adds a file and then changes the pointer with an ordinary edit. Conflicts, kept versions, waiting and retry then work for files with no extra rules.

- **On this computer.** Write to a private temporary file, check length and digest, flush, publish under a permanent name, then save the record that points to it. After a crash, a file no record uses is removed. A missing file is reported and never replaced by an older one.
- **In the cloud.** The path is `<workspace>/datasets/<dataset>/<version>.parquet`. The storage rules allow a new object only for a version row the person may edit, and never allow replacing one. The upload uses the [resumable protocol](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) that the web already uses. An upload link lasts up to 24 hours. After that the upload starts again under the same name.
- **Switching to a new version.** The edit that moves the pointer waits for the upload. The server checks in the same transaction that the object exists with the right length. Every reader checks the digest before use and keeps the last good version if it does not match.
- **Cleaning up.** A server job removes versions that no record, kept version or running upload uses.
- **Original source files stay on the computer.** CSV, spreadsheet and PDF originals are never uploaded. "May upload", "wants to upload" and "is in the cloud" are three separate facts. The first two are checked again before each piece of work. Another computer can see the description of a dataset that is only on this one, and why it cannot be analyzed there.
- **Keep on this computer only.** Before the cloud copy is removed, this computer must hold the exact current version and any [original kept by the web](../../src/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync.tsx) that would go with it. If the version changed in the meantime, it starts again. Until then the app says the cloud copy still exists.
- **Moving from today's path.** The current [web path](../../src/clients/storage/DatasetParquetStorageClient/utils.ts) has one file per dataset that is replaced in place. A dataset without a version row is read from the old path. The first new version switches it, and from then on the server refuses writes to the old path. Web, jobs and desktop change together, through one shared function that finds the file.
- **Queries** use only complete, permitted versions. If a file is missing, the result says what is missing. It is never a smaller total. The desktop design owns DuckDB and its limits.

## Worked examples

### A new feature with no offline code

A workspace adds saved chart labels. The author writes the table with its usual policy, the `ChartLabel` model, its parsers and the client shown [above](#the-usual-case-nothing-new). That is all. The build finds the client, the local table is generated, and rows sync. Offline, a new label gets its id at once, a second edit builds on it, and lists and counts update. After a restart it is still there. On reconnection the insert is sent, then the edit. If someone changed the same label on the web, both texts are kept. The standard tests for a synced model run for it without being written.

### Comments

[CommentClient](../../src/clients/comments/CommentClient.ts) already has this shape, so comments work offline with no change to the client. A reaction waits for its comment. Delete is an edit of `deleted_at`. The [triggers](../architecture/case-activity-architecture.md) write the audit events on the server, and the next pull brings the real event. The waiting entry and the real one share the comment's id, so the card appears once.

### Import a file, then use it in a crosswalk

The import writes the Parquet file and saves the dataset, its columns and its source as one command. The [procedure](../../supabase/schemas/60.rpc_datasets__add_dataset.sql) gets an optional id for each column, so the computer can name them. [Saving the crosswalk](../../supabase/schemas/50.rpc_crosswalks__save.sql) is a command whose preview is the document on the screen. It refers to the new dataset, so it waits for the import. Hidden members stay hidden: the preview covers only what the person saw, and the procedure keeps the rest as it does today. [Combining](../../supabase/schemas/71.rpc_crosswalks__save_combined_dataset.sql) runs locally and lists what it used in `requires`. If a member changed, the server refuses it and the app combines again. If the import is refused, the crosswalk edit waits with it and the file stays.

### Crosswalks with limited access

The [layout and mapping policies](../../supabase/schemas/23.rls.crosswalks__layouts_and_mappings.sql)
apply to every pull. A Data Sources viewer sees the shared output columns.
A layout is visible if it is empty on the server or holds at least one dataset
the person can open. Its mappings follow it. Each membership still requires
access to its own dataset. A mixed layout can therefore be visible with only
some of its members. An empty local membership list cannot prove that a layout
is empty on the server.

- **Reads (S02 to S04, S07, S09).** Compare the full set of permitted rows
  with the [web mapping query](../../supabase/schemas/50.rpc_crosswalks__list_mappings.sql),
  including results larger than one page. The [desktop client](../../src/clients/crosswalks/CrosswalkClient.ts)
  reads mappings from the local rows for this crosswalk. Apply the same visibility rules
  to drafts, previews and mapping exports after a restart.
- **Editing (S07).** The [hidden-layout count](../../supabase/schemas/50.rpc_crosswalks__count_hidden_layouts.sql)
  is an editor-only, online answer. For a saved crosswalk, allow local rows
  to open offline. While the count is unknown or positive, keep the reference
  and column removal locked. A failed or cached count never means zero.
  A fresh count of zero still leaves the usual mapping checks in force.
- **Combining (S07, S15, S16).** Keep the separate check for unreadable
  datasets in layouts that are not skipped. A visible layout can still
  contain an unreadable member. Use the last authorized answer for the same
  inputs when available offline. An unknown answer or missing input cannot
  authorize a combined save. Check again on the server before applying it.
- **Saving (S12, S15).** Preview only the rows the person could see.
  The [save procedure](../../supabase/schemas/50.rpc_crosswalks__save.sql)
  keeps unreadable memberships and omitted layouts that still hold them,
  including their mappings. It protects the reference and columns those
  layouts depend on. Apply its new hidden count and the IDs of submitted
  layouts that became hidden. Remove their layouts and fills from the saved
  and working drafts, keeping other edits made during the save. An older
  count request must never overwrite this result.
- **Losing access (S04, S13, S23).** Use the last complete authorized
  snapshot offline. When a fresh check removes access, clear the affected
  rows, saved answers, previews and local edits under the existing access
  rules. A queued change or an old draft cannot restore hidden data.

### An invitation that needs a seat

The [form](../../src/views/WorkspaceSettingsPage/WorkspaceUsersForm/useWorkspaceInviteModal.tsx) saves a prepared invitation. After reconnecting, the app finds that all ten seats are used and shows two steps: buy a seat, then send the invitation. The first asks for eleven seats at today's price and says ten were seen. If the answer is lost, asking for eleven again changes nothing. If the person says no, the invitation stays prepared.

### Publishing a dashboard

Edits to the dashboard sync like any record. Publishing is prepared with the version the person saw and the columns and rows they chose for each dataset. New choices stay on this computer until the person says yes to publishing. Offline, the app uses the last known choices and shows their age. If it never fetched them for this dashboard, it asks for a connection. After reconnecting, the app shows the audience and the data that would become public, waits for missing files, and runs the [existing publish steps](../../src/clients/dashboards/DashboardClient/publishDashboard.ts). If they stop halfway, the last public version stays up.

## The web, upgrades and later schema changes

**The web shares the contract, not the engine.** It uses the same clients, commands, parsers and errors, with an adapter that calls the server at once. It keeps its session, storage, service worker, [update screen](../architecture/app-updates-architecture.md), DuckDB and query keys. It contains no Rust, no local copy and no queue. Two things change on the web: edits name the record they change, and they go through `sync_apply`. The privacy log there also shows and clears only the signed-in person's entries (S10).

**Query refresh.** On the desktop, TanStack Query runs its functions with no connection, does not retry writes and does not save its cache to disk. The core sends an event after each local save or pull, naming the tables that changed. The hooks refresh the queries that read them. If the window missed an event, it compares a counter and refreshes everything.

**A schema change after launch needs no desktop migration.** The synced tables are a copy of the server's data. When the app starts with a new generated schema, the core builds the new tables beside the old ones, copies the columns that match, marks changed tables for a full comparison, applies waiting operations again and switches, in one transaction. Offline work continues with the old values until the next pull. Three things need care:

| What | Rule |
| --- | --- |
| The few core tables | Numbered migrations in the Rust crate. A copy of the workspace file is kept until the first good start. |
| Waiting operations | Sent in the form they were saved, with the contract number they were saved under. The server accepts that form for as long as it accepts that number. After that, the operation is kept, shown and can be copied into a new edit. |
| Kept versions, saved documents and local-only records | Read through the model's own parser, which must accept what earlier releases wrote. Saved [map settings](../../shared/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/migrateAvaMapConfig.ts) already work this way. |

**Old apps and a new server.** The server changes by adding. A changed command gets a new name and the old one stays while supported apps can send it. The app sends one contract number with each request. A server that no longer accepts it answers **Update required**, and the app keeps its data and unsent work. An older app does not open a newer database. On the web, the app also checks for a [breaking release](../architecture/app-updates-architecture.md) when a save is refused because of an unknown table, an unknown field or an invalid value. The save still reports its own error.

## Enforcement

A rule nobody checks will be forgotten, so a missing piece must fail the build.

| Check | What fails |
| --- | --- |
| Types | A raw database client in feature code, an edit without `from`, a command without a preview decision, a write to an access table outside a command |
| Lint | Importing Supabase, `APIClient`, storage, Dexie or Tauri outside the adapters. This uses the [import rules](../../.oxlintrc.json) that exist today. |
| Catalog test | A table, procedure or server route that a client uses and the catalog does not describe. A synced column that is marked `serverOnly`. An access table used outside commands. A stale generated file. |
| Standard tests | Every client in the catalog gets the same generated tests: create, edit, delete, restart, repeat, refuse, conflict, lost access. A new client is included automatically. |
| Rust core | Any operation, table or field that is not in the catalog |
| List of exceptions | A call that is not on the list, or an entry whose call is gone. A separate check compares the list with the base of the change, before review and before publishing, and fails if it grew. The target is zero before release. |

The tests also prove that the checks work: they add a client with no offline code and expect it to sync, then break one rule at a time and expect a failure.

**During development (D1).** These checks cannot stop a change on `develop`.
Each time `develop` is brought into `feat/tauri`, the catalog test and the list
of exceptions show what is new. Cover it as part of the update. A call that the
layer cannot carry yet joins the list, and the update names the milestone that
moves it. The checks protect changes on `develop`
after the owner's merge in U2.

## Testing

| Layer | What it proves |
| --- | --- |
| Shared test data | TypeScript, Rust, SQLite and Postgres agree on encoding, null and missing values, sorting, dates, decimals, large integers and JSON |
| Server tests | For each role and each table, `sync_pull` returns exactly what a normal read returns, and `sync_apply` allows exactly what a normal write allows |
| One simulation | Random edits on two computers and the web, with role changes, deletes, lost answers, repeats and crashes at every step, from a seed that can be replayed. After each run: no edit lost, none applied twice, every replaced value kept, both computers equal to the server, no data without access. |
| Real process tests | The core is killed around each file, database and network step, with a full disk and a damaged file. It then reopens from what is on the disk. |
| Web tests | Existing suites stay green. One end-to-end spec at a time. |
| The real app | One script disconnects, does a day of work, quits, reconnects and confirms, with local stand-ins for email and billing |

The simulation must include these cases, which came out of the design reviews:

- A dataset switches to local-only while its cloud version changes.
- A share or invitation is prepared and withdrawn before reconnecting.
- Two computers ask for a different number of seats.
- A form reads several records while they change. A combined dataset is built from data that changes before it is sent.
- The answer to a new comment is lost, the window reloads and the draft is sent again.
- An accepted request looks failed, and the web changes the same record before the next pull.
- The rename and description case from [conflicts](#conflicts-both-versions-are-kept).
- A person loses edit rights while a file is open and an upgrade copy exists. The clock is set back.
- Access is withdrawn between the server's commit and its answer.
- A kept version was written by an older app.

## Alternatives

Checked against each product's documentation on 26 December 2026. The test was whether it replaces enough of this design while keeping today's row policies as the only permission rules.

| Option | State | Decision |
| --- | --- | --- |
| Save the query cache and pause writes until online. The app already does part of this. | TanStack Query | The cheapest option, and it fails the goal. Screens nobody opened are missing, every feature writes its own offline update code, the edit and its result are not saved together, and conflicts go unseen. |
| [TanStack DB](https://tanstack.com/db/latest/docs/guides/offline-transactions) | Before version 1.0. Has a [SQLite store for Tauri](https://github.com/tanstack/db/blob/main/packages/tauri-db-sqlite-persistence/README.md) and an ordered offline queue with safe repeats. | The closest in spirit. It needs raw SQL access from the window, which the shell forbids. Its guide describes no handling for other people's edits to the same record, dependent records or lost access. It would replace the Ava clients, and we would still write the pull and the server side. |
| [PowerSync](https://docs.powersync.com/resources/feature-status) | Tauri kit in alpha, Rust kit in beta, sync streams released | The best ready-made download path. It needs its own service, and the permission rules written a second time as stream queries. Conflicts, commands and kept versions would still be ours. Look again if the pull fails the capacity test. |
| [Zero](https://zero.rocicorp.dev/docs/when-to-use) | Its documentation rules out offline writes | Does not meet the goal. |
| [ElectricSQL](https://electric.ax/docs/sync/guides/writes) | Apache-2.0, reads only | A service and a second set of access rules, and all writing would still be ours. |
| [RxDB](https://rxdb.info/premium/), [Triplit](https://github.com/aspen-cloud/triplit) | Document or full-stack databases | A second data model beside Ava models and Postgres. The Triplit client package declares AGPL-3.0. |
| [Replicache](https://replicache.dev/) | In maintenance mode | No new use. |
| [SQLite-Sync](https://github.com/sqliteai/sqlite-sync), [Turso Sync](https://github.com/tursodatabase/turso/blob/main/bindings/javascript/sync/README.md) | Automatic merging, or another database service | Arrival order, kept versions and procedures do not fit. |
| [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) | Change notifications | Possible later hint to pull sooner. Not a way to move data, because a disconnected computer misses events. |

### Simpler designs inside this one that were tried and rejected

| Idea | Why not |
| --- | --- |
| Pull by "changed since" time or number | Misses withdrawn access, old rows newly shared, deletions and transactions that finish late |
| The last edit wins, with no comparison | Replaces someone's work in silence |
| One transaction per table row, with no grouped saves | A dataset without its columns could reach the server |
| Run invitations and purchases by themselves after reconnecting | Rejected by the owner (O2). They would run on facts that are days old. |
| Keep web writes as they are | A web edit could replace an offline edit and nobody would know |

### Parts left out on purpose

Each of these was considered and gives nothing that the simpler part does not. Do not add one without a failing test that needs it.

| Left out | The simpler part that does the job |
| --- | --- |
| Prepared snapshots stored on the server per person, with expiry, access counters and a list of everything that can change access | One comparison in one read-only function. It compares everything each time, so there is no list to forget. Deletion evidence is used for refusals only. |
| Version numbers attached to records in memory, with special reads for the web | The values the person saw, sent with the edit |
| Change-tracking triggers, side tables and deletion markers on every table for pulls | `sync_apply` as the one way to write, and one table of replaced versions |
| Temporary ids, and translating them inside documents and files | Ids made on the computer |
| A dependency graph, a fair scheduler and server checks of earlier receipts | One ordered line per workspace, where an operation can only wait for an earlier one |
| A small query language shared by SQLite and Postgres | TypeScript over ordinary reads, `include`, and database views |
| Policy templates and a generated right for each action | Today's row policies and today's checks |
| Saved approvals, delivery receipts and billing reservations for delayed actions | Asking when online and running the normal command, made safe to repeat |
| A frozen local schema and a converter for each Postgres change | Rebuilding the local copy from the new generated schema |

## Risks and decisions

| Risk | What limits it |
| --- | --- |
| Pulls cost too much for a large workspace or many people | S04 measures it with 100,000 rows and rewrites slow policies. If polling is still too expensive, a change counter per workspace can skip unchanged polls. Nothing else changes. |
| Changing how the web writes breaks a web feature | S06 moves one client at a time, and the server tests compare both ways of writing for every role. |
| Previews grow into second copies of procedures | A preview may only list rows. Prefer `saveTogether` for new features, which needs no procedure. |
| A stored procedure cannot be called safely by name with typed input | This was not part of the proof. S12 tests it first. The fallback is one small wrapper per procedure, generated from the catalog. |
| New work on `develop` arrives without support | The catalog test lists it at each update. |
| Local data grows | Space by workspace is shown. Files that can be downloaded again are removed first. Unsent work and only copies are never removed automatically. |

The owner decided full offline coverage (D5) and "later arrival wins, keep both" (D6) in the roadmap. These belong to this design:

| ID | Question | Options and why the others were rejected | Recommendation | Status |
| --- | --- | --- | --- | --- |
| O1 | How long may the app open a workspace without checking online? | **One day:** stops work on a longer trip. **Seven days.** **A limit per workspace:** useful, but more settings than the first release needs. | Seven days | **Decided: 7 days by default.** Later, outside this work, a workspace admin can set the limit and different limits per person (AVA-989). |
| O2 | Do prepared access changes, invitations and purchases run by themselves after reconnecting? | **Run by themselves:** rejected, because people, prices and access may have changed since. **Confirm online.** | Confirm online | **Decided: confirm online.** The app shows what will change now and waits for a yes. Changes that only remove access can run by themselves. |
| O3 | How long is a replaced version kept? | **Forever:** storage and private content grow without end. **A fixed time from the edit:** someone who is away could lose their version unseen. **Until reviewed, then a further period.** | Until reviewed, then 30 days | **Decided: kept until someone reviews it, then 30 more days.** |
| O4 | Who can see a replaced version? | **The two people involved:** the one whose value was replaced and the one who replaced it. **Everyone who can edit the record:** more people can help, but text someone has already corrected is shown to people who never saw it. | The two people involved | **Decided: the two people involved.** A wider audience would be a change to one policy. |

## Milestones

The [desktop roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#milestone-overview)
sets the order for the combined work. Each milestone below defines the outcome
and checks for its part of the offline core.

### Rules for every milestone

- **Publish each milestone as a pull request** into `feat/tauri` or its parent
  milestone's branch when stacked, never `develop` or `main`. Each merge needs
  the owner's approval of that pull request. If changes remain at the review
  limit, open the pull request with the list and handle each item in a separate
  pull request in the [final milestone](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#outstanding-changes)
  after T33. Stop before U1. The owner handles U1 to U3.
- **Check the published head locally.** The `develop` pull request checks do
  not run on these branches. Run the applicable suites on that commit, one
  end-to-end spec at a time. Use an Apple Silicon Mac, local Supabase and
  stand-ins for email and billing. No desktop builds on GitHub before T33.
- **Database changes stay local** until the owner deploys them. A milestone
  that changes the schema first gives its worktree its own local Supabase, as
  the [rules](../rules/local-supabase.md) say.
- **Tests come first**, and a milestone ends with type check, lint, the unit tests of what it touched and the standard tests of S03 all passing.
- **The web stays green.** A milestone that touches a shared client runs that client's web tests and its end-to-end spec.
- **Explain failures.** Before changing a failure message or the code that
  selects it, read the [error message rules](../rules/error-messages.md).
  Pass stable reasons from the core and clients. Test that the
  [translated message](../rules/i18n.md) names the action, explains the
  cause when known and offers the right next step. Include an unknown reason
  and an uncertain result where applicable. Keep internal errors private.
- **The list of exceptions may only get shorter.** It starts in S03. A milestone never adds a call of its own. Only code that was written without the list, such as an update from `develop`, may bring new entries, and S21 removes the last one.
- **The test host.** Until the desktop shell is ready, the core runs in a small test program. It gives the web page in a headless browser the same typed calls the shell will give, over a local connection, with a local test user's session. It is never part of a release. This lets most of the work start before the shell and lets a browser test drive it.

### What they need from the desktop shell

The [ports](#what-the-desktop-shell-must-supply) below are matched to desktop
milestones in the [roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#when-each-offline-milestone-can-start-in-the-app).

| Capability | First needed by |
| --- | --- |
| **Host**, **Session**, **Profile** and **Signals**, plus a script that can drive the packaged app against local Supabase | S09 |
| **Local data engine**: import a file to Parquet and query it | S16 |
| **Files**: publish a complete file, resume an upload or download | S16 |
| Everything above in one packaged app | S23 |

The other milestones, 18 of the 23, need nothing from the shell.

### Overview

| ID | Outcome | Depends on | Shell |
| --- | --- | --- | --- |
| S01 | One comment makes the whole trip: offline, restart, server, web and back | None | No |
| S02 | The server functions are complete and tested for every role | S01, T03 | No |
| S03 | Every client is found by itself, and the exceptions are listed | S01, T01 | No |
| S04 | A whole workspace arrives and stays correct | S02, S03 | No |
| S05 | The queue survives refusals, lost answers and crashes | S02, S03, S04 | No |
| S06 | Conflicts keep both versions, from the web too | S05 | No |
| S07 | Combined reads and server answers work offline | S04 | No |
| S08 | People see what is waiting, refused or replaced | S06 | No |
| S09 | The core runs inside the desktop app | S04, S05 | Yes |
| S10 | Records for this computer only have a safe home | S03 | No |
| S11 | Local data survives an app upgrade | S04, S05 | No |
| S12 | Saves of several records and dataset procedures work offline | S06, S07 | No |
| S13 | Access ends when it should | S09 | Yes |
| S14 | Dataset files have versions, on the server and the web | S06 | No |
| S15 | The remaining procedures work offline | S12 | No |
| S16 | Import offline, then upload and download files that can resume | S09, S12, S14 | Yes |
| S17 | Sharing and roles: prepared offline, confirmed online | S08, S12 | No |
| S18 | Invitations and members | S17 | No |
| S19 | Billing and creating a workspace | S17 | No |
| S20 | Publishing and server jobs | S16, S17 | Yes |
| S21 | No exceptions are left | S10, S15, S16, S18, S19, S20 | No |
| S22 | The package works in another project | S12 | No |
| S23 | A full day offline in the packaged app, at full size | S11, S13, S21, S22 | Yes |

These are the [combined waves](../roadmaps/2026-12-26-desktop-tauri-roadmap.md#dependency-flow)
for delivery. S09 waits for T09, S16 for T11, and S23 for T15 and T25.
For integration, S02 needs T03’s database changes and S03 needs T01’s
package lock. Neither needs the running desktop app.

```text
Wave 1   S01
Wave 2   S02  S03
Wave 3   S04 -> S05   S10
Wave 4   S06  S07  S11
Wave 5   S08  S09  S12  S14
Wave 6   S13  S15  S17  S22
Wave 7   S16  S18  S19
Wave 8   S20
Wave 9   S21
Wave 10  S23
```

Milestones in one wave can run together when they edit independent files.
S03 moves the catalog out of `store.rs`. S04 then adds the first-pull guard
and transaction access there. S05 starts from that revision and changes the
queue and events in the same file. Pulling and sending stay separate.

S06 and S07 both touch shared clients. S06 changes how records are edited, S07 how they are read. S18 and S19 both use the seat count, so S19 owns the seat command and S18 calls it through the interface S17 defines. If the shell is late, only S09, S13, S16, S20 and S23 wait, plus S21 at the end. The longest chain is S01, S02, S04, S05, S06, S12, S16, S20, S21, S23.

### S01. One comment makes the whole trip

- **Outcome:** On a case page, a person with no connection posts a comment and edits it. The program is killed and started again. The comment is still there. After reconnecting, the web shows it exactly once, and an edit made on the web comes back.
- **Depends on:** Nothing.
- **Scope:** The three parts of the package in their smallest form. The binding for a standard client, using comments and the cases they belong to. The Rust core with one SQLite file, one transaction for the edit and the queue, one ordered send and one pull. `sync_pull` and `sync_apply` for row changes, with stored answers. The test host.
- **Out of scope:** Conflicts, other tables, files, procedures, a status screen, the desktop shell.
- **Done when:**
  1. A browser test does the outcome above against local Supabase, using the existing case page and comment client. No comment code mentions offline.
  2. The core is killed after the local commit, after the request leaves and after the server commits. Each run ends with one comment.
  3. Two test users with different access to a workspace each get only what a normal read gives them.
  4. The audit entry comes from the server's trigger, and the card appears once.

### S02. The server functions are complete

- **Outcome:** For every role and every table that can sync, pulling returns exactly what a normal read returns, and applying allows exactly what a normal write allows.
- **Depends on:** S01 and T03 for the generated database types and grant checks.
- **Scope:** `sync_pull` for all column types, views, tables without a workspace column and children by parent, with limits by rows and bytes. `sync_apply` for insert, update, delete, upsert, bulk changes, `onlyIfUnchanged` and `requires`. Stored answers, last writer per field, replaced versions and the 30 day cleanup. Contract number, server id and **Update required**. The kit as SQL that another project can install.
- **Out of scope:** Named procedures (S12). Any screen.
- **Done when:**
  1. Database tests compare pulled rows with a normal select for owner, admin, editor, viewer, a person with one share, and a stranger, across all listed tables.
  2. The same edits through `sync_apply` and through a normal write give the same rows or the same refusal, including triggers that check the role.
  3. Repeats, five copies at once, a reused id, a deadlock and a deferred check all give the answer this document promises.
  4. Three readers and a constant writer end equal to the server, with no pull over ten requests.
  5. A caller who is not signed in cannot sync. The private sync helpers cannot be called directly by a client.
  6. [Deletion evidence](#proof-of-deletion-px5) and the prior writer check work for every synced table. The access results match today's rules.
  7. Compare crosswalk layouts, memberships and mappings with direct reads for each role. A visible crosswalk alone does not grant access to its children.
  8. The public apply function can claim and settle a receipt. Direct calls to either receipt helper fail. Check the exact grants.

### S03. Every client is found by itself

- **Outcome:** Adding a normal model, parser and client is enough for it to be in the catalog. Nothing else is registered.
- **Depends on:** S01 and T01 for the workspace lockfile.
- **Scope:** The build step that imports the clients and joins them with schema facts from the existing generator. The generated catalog and local tables from it, replacing the hand-kept table list. `serverOnly` marks. The list of tables that decide access and its test. The generated standard tests. The checked-in list of exceptions: every custom query, custom write, procedure call, server route and direct import that has not moved yet.
- **Out of scope:** Moving those exceptions.
- **Package.** Use `@avandar/sync` at the public boundary. Keep dynamic defaults in the catalog as expressions evaluated on insert.
- **Done when:**
  1. A test adds a made-up model with a client only. It appears in the catalog and passes the standard tests on the test host. The tests for deletes and conflicts join in S06 and the test for lost access in S13. Until then they are listed as pending.
  2. Removing a parser field, adding an unlisted table, calling an unknown route or importing Supabase in a feature each fail a named check with a message that says how to fix it.
  3. The same input always gives the same generated files, and a stale file fails.
  4. The 23 clients with no custom methods are in the catalog.
  5. The inventory shared with T08 includes both [hosted chat paths](2026-08-11-tauri-desktop-migration-design.md#hosted-chat),
     consent and title requests, the [map and dataset reads](../../src/clients/maps/readChatMap/readChatMap.ts)
     and the conditional dashboard write from a chat card. They use existing
     tables. Chat history and cards are local records (S10). The [consent secret](2026-08-11-tauri-desktop-migration-design.md#desktop-consent-px1) is live and native-only on desktop.
  6. Inventory the five crosswalk tables, the two mapping read paths, both editor checks and the new save result. Generate the current membership index once.
  7. Two inserts in the same open store get their own creation times and the active person’s ID. Replaying an insert preserves those values.

### S04. A whole workspace arrives and stays correct

- **Outcome:** Opening a workspace once makes all its data available offline, including screens nobody visited. After any change on the server, the computer matches what the person may see.
- **Depends on:** S02, S03.
- **Scope:** Account data and the list of workspaces. All catalog tables. Collecting rows aside and switching at once. **Not downloaded yet** as a typed reason with progress. When to pull. The sync folder per workspace and **Remove from this computer**. Refreshing the right queries. Rewriting slow row policies as set tests on the visible parent.
- **Out of scope:** Data files (S16). Losing access while offline (S13).
- **Done when:**
  1. After one sync the network is cut, and the main screens of the seeded workspace show the same data as the web.
  2. A new share on an old record, a withdrawn share, a role change, a deletion with children and a moved record all arrive in one sync. Each leaves the computer equal to the server for that person.
  3. Stopping the core at any point of a first or later pull leaves the previous complete data in place.
  4. For every rewritten policy, a test lists what each role gets before and after. Any difference is explained, and a child whose policy follows its parent is returned only when that parent is visible.
  5. With 100,000 rows, no single request takes over 4 seconds on the development Mac, an unchanged check takes under 1 second, and the window keeps responding. If this fails, stop and report the numbers before continuing.
  6. For a dashboard that references a map with separate source and boundary
     datasets, each record follows its own visibility rules.
  7. After a grant or withdrawal, the offline copy has exactly the layouts, memberships and mappings the server returns. Test an empty layout, a mixed layout and one with no readable dataset.
  8. While the server delays a pull on a previously downloaded workspace, a local read and a new save each finish within 250 ms. When the pull completes, the saved edit is still visible.

### S05. The queue survives anything

- **Outcome:** No edit is lost or applied twice, whatever fails and whenever.
- **Depends on:** S02, S03, S04.
- **Scope:** The ordered line per workspace. All states in this document except Prepared. Waiting on a refused insert. Repeating an unknown request before pulling. Retry times. Undo before sending. The operation id in the shared form hook and in saved drafts. Full disk and damaged files. The simulation with random edits and crashes.
- **Out of scope:** Comparing values (S06). Screens (S08).
- **Done when:**
  1. The simulation runs 10,000 random schedules in about a minute, prints the seed of a failure, and a wrong rule added on purpose is found.
  2. A refused insert holds only the operations that use its record. Fixing it sends them in order. An operation waiting for a file holds only those that use the same record.
  3. Stop the app at each file, database and network step. On restart, report a failed local save only if the edit is absent. A saved edit with a missing server reply stays pending.
  4. The lost answer, reload and send again case makes one comment.
  5. With a full disk, a save fails with a clear reason and earlier work is intact.
  6. A slow reader can detect a gap and refresh after the event buffer fills. The change sequence never goes backwards.
  7. With a send held open, a local read and a new save each finish within 250 ms. Release that request and stop before the next dispatch. The original edit settles once and the new one is still waiting.

### S06. Conflicts keep both versions

- **Outcome:** When two people change the same field, the later arrival wins, and the other value can be found and restored, whether each edit came from the web or a desktop.
- **Depends on:** S05.
- **Scope:** `from` in update and delete, required by the type, and all callers changed. Comparing values. Deletes with children. Replaced versions as a synced table with its policy (O3, O4). Restore and **Save as a copy**. Web writes through `sync_apply` with today's return values and errors.
- **Out of scope:** Automatic merging (AVA-987). The comparison screen (S08).
- **Done when:**
  1. Every row of the conflict table in this document is a test, with web and desktop in both orders.
  2. A background refresh, a copied object, a saved draft and a restart between reading and saving do not change the result. With proof of deletion, an edit to a deleted record keeps the person's text and can be saved as a copy.
  3. A person who may not read a record cannot read its kept versions. A person who lost access before a deletion cannot either.
  4. All web tests of the changed clients pass. Preserve existing web messages when the cause and remedy are unchanged and the text meets the error message rules. Check any changed failure handling against those rules.
  5. The 30 days start at review, checked with a test clock.
  6. A copy is offered only with positive deletion evidence. A required erasure leaves no copy or kept version.

### S07. Combined reads and server answers work offline

- **Outcome:** Screens that join data or ask the server a question work without a connection, or say exactly what is missing.
- **Depends on:** S04.
- **Scope:** `include` by foreign key on both platforms. Views with a key. Saved server answers with their age. Live calls with a reason. The one boundary that shows missing answers. Moving every existing custom query to one of these.
- **Out of scope:** Custom writes (S12, S15).
- **Done when:**
  1. No custom query is left on the list of exceptions.
  2. Members with roles, invitations with groups, workspaces with their plan, "which datasets may I edit" and permitted crosswalk mappings work offline after one sync. For unchanged inputs, reuse the last authorized answer about unreadable datasets offline. The hidden-layout count still needs a connection. An unknown count keeps the reference and column removal locked.
  3. The same `include` gives the same result on SQLite and on the server, with missing parents, nulls and sorting.
  4. A question with new parameters asked offline says it needs a connection. It never returns an empty answer.
  5. After an offline restart, chat can read permitted datasets, columns and
     codes without a browser cache. Keep hosted chat and its saved-map checks
     live. A stored card cannot establish current access.
  6. A pending comment appears in the offline activity feed in the production build without the test host’s projection. Delivery leaves one copy.

### S08. People see what is waiting, refused or replaced

- **Outcome:** A person always knows whether their work has reached the server, and can act on what has not.
- **Depends on:** S06.
- **Scope:** A small permanent status. A list of waiting, refused and blocked items with fix, copy, retry and discard. The comparison of two versions with restore, on the web as well. Last sync time, space used, **Update required**. A place for prepared actions, used from S17. Keyboard, screen reader, right-to-left and translated text.
- **Out of scope:** The confirm step itself (S17).
- **Done when:**
  1. Browser tests reach each state and act on it with the keyboard alone.
  2. A refused edit can be corrected and sent without losing the draft. Test a verified fix that runs only on request and a case that needs instructions. Never offer an action the person cannot take.
  3. The author of a replaced value is told on the web and on the desktop, and can restore it.
  4. Accessibility checks pass, and screenshots of each state are saved for the owner.

### S09. The core runs inside the desktop app

- **Outcome:** The S01 test and the main S04 and S05 tests pass in the real desktop app.
- **Depends on:** S04, S05. Shell: Host, Session, Profile, Signals, and a script that drives the app.
- **Scope:** The six ports joined to the shell. Typed calls and events in place of the test connection. Sync at start, foreground, wake and reconnect. Finishing safely on close. The old online-only route limited to the list of exceptions.
- **Out of scope:** New sync features. Files. Locking (S13).
- **Done when:**
  1. The driving script posts a comment offline, quits, starts again, reconnects and finds it on the server.
  2. A call that is not in the catalog, or that names another person's folder, is refused by the native side.
  3. No token appears in the window, the logs or the local database.
  4. Killing the app and reloading its window during a save both end correctly.
  5. Open a synced crosswalk offline after restarting the app. Only permitted mappings appear, even without a fresh hidden-layout count.
  6. An update without a workspace ID uses the active workspace. An update naming another workspace is refused before it is queued.
  7. Repeat the S04 and S05 delayed-request checks through the packaged app. A reply from a previous session cannot change the current workspace.

### S10. Records for this computer only

- **Outcome:** Consent records, chat history, clarifications and the list of local datasets survive a restart and remain private to one person on this computer. The sync queue never sends them.
- **Depends on:** S03.
- **Scope:** `createLocalCrudClient`, with the account or workspace database on the desktop and Dexie on the web. Sorting every existing Dexie store and the chat's browser storage into local records or a cache that can be thrown away.
- **Out of scope:** Moving data from any older desktop app.
- **Done when:**
  1. The existing tests of the three clients pass on both stores.
  2. Two people on one computer never see each other's records, in the web app too.
  3. A test shows that no operation is ever created for them.
  4. Every Dexie store has a recorded home.
  5. Switch chats or accounts during a turn, then restart. Restore the
     [right thread](../../src/components/ChatPanel/useAvandarChatRuntime/chatSessionLifecycleHelpers.ts),
     session list, pending cards, drafts and context tray for each person and
     workspace. Keep consent decisions with the messages, including the
     approved wording or exclusion from hosted requests. Restore each
     [clarification label](2026-08-11-tauri-desktop-migration-design.md#hosted-chat)
     with its own message while preserving the original answer text. Neither
     the label nor the thread creates a sync operation. Never persist
     one-use approval handles, secrets or acknowledgements. Dataset and schema caches can be rebuilt.

### S11. Local data survives an app upgrade

- **Outcome:** After an update with a changed schema, everything is still there and unsent edits are sent.
- **Depends on:** S04, S05.
- **Scope:** Rebuilding the synced tables from a new catalog. Numbered migrations for the core tables. The safety copy. Old operations, kept versions and saved documents. Refusing to open a newer database. **Update required**.
- **Out of scope:** The updater itself.
- **Done when:**
  1. A test upgrades across three made-up schemas with a column added, removed, renamed and retyped, a table added and removed, and ten waiting edits. All edits arrive.
  2. Stopping at any point leaves either the old or the new database working.
  3. An operation that the server no longer accepts is kept, shown and can be copied.
  4. No Postgres migration in the test needed a hand-written SQLite file.

### S12. Several records at once, and dataset procedures

- **Outcome:** A save that touches many tables works offline as one unit.
- **Depends on:** S06, S07.
- **Scope:** First, proof that `sync_apply` can call a procedure by name with typed input under the caller's rights. Then `saveTogether`, `defineCommand`, previews and the test that compares a preview with the server. Moving the procedures that add datasets, columns and location settings, with an optional id for each row they create.
- **Out of scope:** Other procedures (S15). File contents (S16).
- **Done when:**
  1. A new three-table feature in a test uses `saveTogether` with no stored procedure and passes the standard tests.
  2. Creating a dataset offline shows it with its columns at once. Edits to those columns made before sending arrive on the right rows.
  3. A preview changed to be wrong fails its test.
  4. A combined save where one row is refused changes nothing on the server.
  5. Old calls without ids still work for the web.

### S13. Access ends when it should

- **Outcome:** The app never shows data the last check no longer allows, and lost data leaves the computer.
- **Depends on:** S09. Shell: Session, Profile, Signals.
- **Scope:** The 7 day limit (O1) and the clock rule. Check before pulling and sending. Locking and clearing the window. Losing a workspace or a record. The **Remove from this computer** action. Signing out with unsent work. Two people on one computer.
- **Out of scope:** Limits set by an admin or per person (AVA-989).
- **Done when:**
  1. With a test clock: day 6 opens, day 8 asks for a connection, and setting the clock back does not help. Unsent work is still there after the check.
  2. After a person is removed from a workspace, its folder is gone after the next sync, even if the app is killed halfway. A search of the profile folder for marked test text finds nothing.
  3. After losing access to one dataset, the same search finds none of its rows, files or edits. With proof of deletion, an unsent edit is still there to copy. An answer that the dataset is unavailable removes it. A connection failure removes nothing.
  4. A session ended on the server locks the app at reconnect although its token has not expired. A failed connection does not lock it.
  5. Unsent work of person A is never sent as person B.
  6. A change of account or workspace stops the outgoing chat. A late result
     or approval cannot act in the new chat. Reopening an old card after loss
     of access cannot show a preview or place the map.
  7. When the last readable dataset in a layout becomes inaccessible and only hidden members remain, remove the layout and its mappings from local data, drafts and future exports. Keep the parts still allowed.

### S14. Dataset files have versions

- **Outcome:** Replacing a dataset's data never damages the version others are reading, on the web as well.
- **Depends on:** S06.
- **Scope:** Version rows, the pointer, storage rules, the check at the switch, one shared function that finds a file, cleanup, and the change from the old path. Web upload, replace, download and delete, and the server jobs that read files.
- **Out of scope:** Desktop transfers (S16).
- **Done when:**
  1. Two web sessions replace one dataset's data at the same time. The later one wins, the other version is kept, and neither reader gets a mixed file.
  2. The pointer cannot move to a missing or incomplete object, and an object cannot be replaced.
  3. An existing dataset with a file at the old path still opens. After its first new version, a write to the old path is refused.
  4. Storage rules are tested for each role, and cleanup never removes a version in use.

### S15. The remaining procedures work offline

- **Outcome:** Crosswalks, dictionaries, concepts, statuses, plugin settings and manual locations can be edited offline.
- **Depends on:** S12.
- **Scope:** One command each, with a preview. `requires` for combined datasets. The dashboard and map saves that must fail when the record changed.
- **Out of scope:** Access and ownership procedures (S17). Rewriting procedures that work.
- **Done when:**
  1. No custom write is left on the list of exceptions, apart from those named in S16 to S20.
  2. Each command passes the preview comparison and the standard tests.
  3. Saving a crosswalk preserves unreadable members and omitted layouts that still hold them, including their mappings. Apply the returned count and remove newly hidden layouts from both drafts without losing other edits.
  4. A combined dataset whose inputs changed before sending is refused and computed again.
  5. An offline edit of a dictionary and of a crosswalk that uses it arrive in the right order.
  6. A confirmed saved-map card keeps the [dashboard's conditional save](../../src/clients/dashboards/updateDashboardRowIfUnchanged.ts).
     Recheck workspace, dashboard edit rights, map and dataset access before
     each online write. Retrying the same card adds at most one block, even
     when it was moved into a nested section. Placing it in the open editor
     leaves it unsaved. T16 and T24 depend on these saves and start in wave 7 (PX3).

### S16. Import offline and transfer files

- **Outcome:** A person imports a file with no connection and analyzes it at once. If they chose to upload, the data arrives later, even over a poor connection.
- **Depends on:** S09, S12, S14. Shell: Files, Local data engine.
- **Scope:** File fields. Edits that wait for a file. Uploads and downloads that resume. Background download within limits. **Keep on this computer only**. Missing files in queries. Space and removal of files that can be downloaded again.
- **Out of scope:** The import screens and DuckDB itself.
- **Done when:**
  1. In the desktop app, import offline, use the dataset in a crosswalk and a dashboard, restart and reconnect. A second permitted person sees the details and data. A person without access sees neither the membership nor layouts and mappings that depend solely on hidden datasets.
  2. A 200 MB upload and download survive repeated disconnects and a restart, with steady memory use and matching digests.
  3. Test text in the original source file is never in any request.
  4. Changing the cloud version during **Keep on this computer only** never leaves zero complete copies.
  5. A dashboard with one missing file names it and shows no total.

### S17. Sharing and roles: prepare, then confirm

- **Outcome:** Access changes can be prepared offline. Nobody gains access until the person says yes to what the change means now.
- **Depends on:** S08, S12.
- **Scope:** `confirm` for commands and the shared confirm step. Commands for shares, roles, groups, private and ownership, on the web as well, each naming the wanted end state and the state that was shown. Changes that only remove access.
- **Out of scope:** Invitations, billing, publishing.
- **Done when:**
  1. A share prepared offline changes nothing on the server or in local access until confirmed. The confirm step shows current names and roles.
  2. If the group, role or resource changed after the person was shown it, the server refuses, and the app shows it again.
  3. Prepare a share, make it private, reconnect: no share is ever created.
  4. Removing access runs without a question. A change that both removes and gives access asks.
  5. Access tables can no longer be written outside commands, and the last administrator cannot be removed.

### S18. Invitations and members

- **Outcome:** Invitations can be written offline and are sent once, after a yes.
- **Depends on:** S17.
- **Scope:** Invite, resend, cancel, accept, change groups and remove a member. An id made on the computer. The email state on the invitation. Local email stand-in.
- **Out of scope:** Buying seats (S19). A new email design.
- **Done when:**
  1. An invitation prepared offline, confirmed, and whose answer is lost makes one invitation and one email.
  2. No free seat, an address already invited, a withdrawn role and an expired invitation each give a clear message and keep the draft.
  3. Cancelling before confirming sends nothing. Cancelling afterwards makes the link useless.
  4. A failed email shows on the invitation, and trying again does not make a second invitation. After 24 hours with an unknown result the app asks.
  5. An invitation for another address cannot be accepted.

### S19. Billing and creating a workspace

- **Outcome:** Plan and seat changes can be prepared offline and are charged once, at the price that was confirmed. A new workspace can be created offline.
- **Depends on:** S17.
- **Scope:** Last known plan, use and price with age. Commands for seats and plan that name the wanted total and the total that was shown. Hand-over to the provider for payment. Creating a workspace with ids from the computer, its address check and its free plan. Local billing stand-in.
- **Out of scope:** Card entry in the app. Changing prices or plans. The real provider.
- **Done when:**
  1. "11 seats, I saw 10" sent twice, or with a lost answer, ends at 11 with one change at the stand-in.
  2. A new price, or a different current total, returns to the confirm step.
  3. The plan on the screen changes only after the server reports it.
  4. A workspace created offline can be used at once. If its address is taken, a new one can be chosen and all its waiting work then arrives.

### S20. Publishing and server jobs

- **Outcome:** Publishing can be prepared offline. Jobs can be requested offline, and their last results stay available.
- **Depends on:** S16, S17. Shell: Files.
- **Scope:** Publish, with the chosen columns and rows, unpublish and the address check for the current dashboards. Requests for finding locations and remote imports, their progress, and the question before using a paid allowance.
- **Out of scope:** Data Pages. New kinds of jobs.
- **Done when:**
  1. A dashboard prepared offline publishes once after a yes, with exactly the version, columns, rows and data shown. If any of them changed, the app shows it again and asks again.
  2. Publishing waits for a missing file and names it. A stop halfway leaves the last public version up.
  3. A job requested offline starts once. Restarting or reloading does not start another.
  4. Nothing is sent to an outside service before the consent that the web asks for today.

### S21. No exceptions are left

- **Outcome:** Every operation in the app goes through the layer, and a new one that does not fails the build.
- **Depends on:** S10, S15, S16, S18, S19, S20.
- **Scope:** Emptying the list of exceptions. Removing the raw SQL bridge, the old online-only route, the raw client from feature types, and the unused sync interface. Bringing in `develop` and moving what is new. The page that tells developers how to build a feature.
- **Out of scope:** New abilities.
- **Done when:**
  1. The list is empty and the checks do not allow a new entry.
  2. A developer using only the guide adds a small feature with two tables and a combined save. It works offline with no sync code.
  3. For each check in [enforcement](#enforcement), breaking its rule makes it fail.
  4. The web build contains no Rust, local database or queue code.
  5. The chat stream, message and consent requests and saved-map checks are
     accounted for as live calls. No direct browser session lookup or raw
     database write remains in the desktop chat flow.

### S22. The package works in another project

- **Outcome:** Someone else can use `@avandar/sync` with their own Ava models and Postgres.
- **Depends on:** S12. Run it again after S21.
- **Scope:** Packed packages, the Rust crate, the SQL kit, a small example with two tables, the reference page, license notices.
- **Out of scope:** Publishing it. Supporting servers other than Supabase.
- **Done when:**
  1. The example installs the packed files in an empty folder outside the repository and passes the S01 and S06 tests with its own schema.
  2. A search finds no Avandar table, route, name or alias in the three parts.
  3. The example has no file from this repository apart from the packed ones.
  4. The installed apply function can claim and settle receipts in the example schema. Direct calls to the receipt helpers fail.

### S23. A full day offline, at full size

- **Outcome:** The guarantees in this document are shown in the packaged app with everything switched on.
- **Depends on:** S11, S13, S21, S22. Shell: all capabilities, in one packaged app.
- **Scope:** One script for a full offline day. 100,000 rows. A long random run. A search for secrets. A report for the owner with screenshots.
- **Out of scope:** Other systems, signing, real providers. The desktop roadmap owns those.
- **Done when:**
  1. The script disconnects, imports, edits a crosswalk and a dashboard, comments, prepares a share, an invitation and a purchase, quits and starts again. Meanwhile the web changes the same records and one permission. After reconnecting and confirming, web and desktop match, replaced versions are found and each action happened once.
  2. The simulation runs for an hour with no failure, and its seeds are saved.
  3. With 100,000 rows, a local save shows in under 100 ms and the limits of S04 still hold.
  4. A search of the app, its folder, logs and requests finds no secret, no original source file and no test-only code.
  5. During the disconnected day, withdraw access to the last readable member of a mixed layout. After reconnecting and restarting offline, compare the visible rows and exported mapping with a fresh authorized read.
