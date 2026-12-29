# `ava user delete` and the shared workspace deletion module

<small>

> <table border="0">
> <tr><th colspan="2">Files</th><th colspan="2">Lines</th></tr>
> <tr><td>Changed (total)</td><td>41</td><td>Insertions (+)</td><td>4,173</td></tr>
> <tr><td>Added</td><td>31</td><td>Deletions (-)</td><td>393</td></tr>
> <tr><td>Deleted</td><td>3</td><td>Net change</td><td>+3,780</td></tr>
> </table>

</small>

## 1. Purpose

Deleting a user used to mean running `pnpm db:delete-user --email <email>`,
which called Supabase Auth's admin delete and nothing else. Any user who owned
a workspace, a dataset, or a dashboard made that call fail on a foreign key,
and a user whose workspace held uploaded files would have left them in Storage
even if the call had gone through. The spam sweep<sup>G16</sup>, a planned cleanup of spam
signups that names the accounts to remove by user id, needs to delete batches
of them from production, so support needs a command that removes everything a
user owns, tells the operator what it will
remove before it does, refuses when the deletion would take data other people
use, and can be rerun after a failure partway through.

This change:

- Moves workspace deletion out of the workspace delete route into a shared
  module that the route and the new command both call (§4).
- Reads everything a user owns or appears in, and refuses with a printed fix
  when deleting would remove data someone else relies on (§5).
- Deletes in a fixed order and stops at the first failure, so rerunning the
  same command finishes a partial deletion (§6).
- Shows the target database and the plan<sup>G10</sup>, and deletes only after a
  confirmation or `--yes` (§7).
- Adds a test suite that deletes real users on the local stack and proves
  nothing of them is left (§8).
- Replaces `pnpm db:delete-user` with the new command and a production
  runbook covering backup, dry run<sup>G6</sup>, deletion, and restore (§9).

## 2. Background technical context

```text
apps/ava-cli/src/
├── main.ts                                  (changed)
└── PolarCli/PolarClient/
    └── createPolarCliClient.ts              (changed)
shared/
├── types/AvaSupabaseDbClient.types.ts
└── workspaces/WorkspaceDeletion/            (new)
supabase/
├── functions/
│   ├── _shared/PolarClient/
│   └── workspaces/[workspaceId].delete.ts   (changed)
└── schemas/
docs/user-deletion.md                        (new)
```

<small>

| Unit | What it is |
| --- | --- |
| `main.ts` | The entry point of the `ava` developer command line, which support and engineers run from a checkout. It registers each command group (`user` is new) and loads the env file the invocation names, `.env.development` by default. |
| `createPolarCliClient.ts` | Builds the Polar<sup>G11</sup> SDK client the existing `ava polar` commands use to call Polar, the billing provider. The revoker<sup>G13</sup> in this change builds its client the same way. |
| `AvaSupabaseDbClient.types.ts` | The type of a Supabase client typed with this project's tables. `WorkspaceDeletion` and the new command's readers take one, so the route and `ava` each pass their own service-role client. |
| `WorkspaceDeletion` | The code that removes one workspace: its billing subscription, its stored files, and its row. Shared by the workspace delete route and the new command. |
| `PolarClient` | The edge functions' wrapper around Polar<sup>G11</sup>. The workspace delete route used it to cancel a subscription, and now passes it to `WorkspaceDeletion` as a callback. |
| `[workspaceId].delete.ts` | The edge function behind the Delete workspace button in a workspace's settings. Only the workspace owner may call it. |
| `supabase/schemas/` | The declarative SQL files that define every table, foreign key, and `ON DELETE` action. The deletion order in §6 follows from what they declare. |
| `docs/user-deletion.md` | The runbook an operator follows to delete users from production. |

</small>

## 3. Shape of the solution

This section gives the moving parts and how a run moves through them; §4 to
§9 then take each part in dependency order.

The command is a thin shell around one orchestration function. `UserDeleteCli`
parses the flags and builds the real dependencies it passes in: a Supabase
client with the service-role key<sup>G14</sup> from the env file the invocation loaded, a
function that cancels a Polar<sup>G11</sup> subscription (the Polar revoker<sup>G13</sup>), the terminal
confirmation prompt, and standard output. `runUserDelete` takes those as
arguments and decides everything else: it resolves the user, reads their
footprint<sup>G7</sup> (every row and file the deletion would touch, described in §5),
turns it into a plan<sup>G10</sup> with blockers<sup>G3</sup>, prints it, asks for confirmation, runs the
deletion steps, and returns the exit code. Because the dependencies are
arguments, the unit tests drive every exit path with fakes, and the
local-stack suite in §8 swaps only Polar and the terminal.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  CLI["UserDeleteCli<br/>parses --email or --id,<br/>--dry-run, --yes;<br/>builds the service-role client<br/>from .env.&lt;name&gt;"]
  RUN["runUserDelete<br/>resolve user, read footprint, plan,<br/>print, confirm, run, exit code"]
  READ["UserFootprintReader +<br/>OtherWorkspaceFactsReader<br/>read-only queries"]
  PLAN["makeUserDeletionPlanFromFootprint<br/>pure: footprint to blockers"]
  TEXT["UserDeletionText<br/>pure: plan and result<br/>to printed lines"]
  STEPS["UserDeletion<br/>ordered steps, stops at the first failure"]
  CLI --> RUN
  RUN -- "reads with" --> READ
  RUN -- "plans with" --> PLAN
  RUN -- "prints with" --> TEXT
  RUN -- "deletes with" --> STEPS
  READ ~~~ TEXT
  PLAN ~~~ STEPS
```

> *`runUserDelete` is the one function that decides the order of a run: it calls
> the reader, the planner, the text builder, and the deletion steps in turn.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **footprint<sup>G7</sup>** | Everything the user owns or appears in, read before anything is deleted (§5). |
> | **`.env.<name>`** | The one env file the invocation loads: `.env.development` unless `--env` names another. |

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 300}}}%%
flowchart TD
  READ["UserFootprintReader +<br/>OtherWorkspaceFactsReader<br/>read-only queries: owned workspaces,<br/>rows in other people's workspaces"]
  STEPS["UserDeletion<br/>ordered steps, stops at the first failure"]
  ROUTE["Workspace delete edge route<br/>POST /workspaces/:workspaceId/delete"]
  WD["WorkspaceDeletion (shared/)<br/>subscription, files, snapshots, workspace row"]
  READ -- "counts files with listFiles" --> WD
  STEPS -- "deletes each owned workspace,<br/>failures throw" --> WD
  ROUTE -- "deletes one workspace,<br/>failures are logged" --> WD
```

> *The product's workspace delete route and the command reach the same
> `WorkspaceDeletion` module, so a workspace is deleted the same way from both;
> only what happens when a file removal or a Polar<sup>G11</sup> revoke<sup>G13</sup> fails differs.*

The strands depend on each other in one direction. §4 is the shared module,
which §5 uses to count files and §6 uses to delete workspaces. §5 produces the
plan<sup>G10</sup> that §6 executes and §7 gates. §8 tests §5 to §7 together, and §9 is the
operator-facing procedure built on all of them.

## 4. Workspace deletion becomes a shared module, and the caller decides whether a failed file removal or Polar revoke stops it

This strand is the one change to product code: the workspace delete route now
delegates to a module the command also uses, so this section explains what the
module does and what changed for the route.

### 4.1 One deletion path for the route and the command

`shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts` holds what the
route's handler used to do inline. It lives under `shared/` because the route
runs in Deno (Supabase Edge Functions) and `ava` runs in Node, and `shared/` is
importable from both. The route keeps only its owner check, then calls the
module:

**File: `supabase/functions/workspaces/[workspaceId].delete.ts`**

```typescript {14-23}
export const DeleteWorkspace = POST({
  path: "/:workspaceId/delete",
  schema: { workspaceId: z.uuid() },
}).action(
  async (...) => {
    ...
    if (workspace.owner_id !== user.id) {
      throw new AvaHTTPError(
        "Only the workspace owner can delete a workspace.",
        FORBIDDEN,
      );
    }

    await WorkspaceDeletion.deleteWorkspace({
      supabaseAdminClient,
      workspaceId,
      revokePolarSubscription: async (polarSubscriptionId) => {
        await PolarClient.revokeSubscription({
          subscriptionId: polarSubscriptionId,
        });
      },
      onCleanupFailure: _logCleanupFailure,
    });
    ...
```

The module never imports a Polar<sup>G11</sup> client. The caller passes
`revokePolarSubscription`, because the route has the edge functions'
`PolarClient` while `ava` builds its own SDK client from the env file
(`createPolarSubscriptionRevoker`, §6.3). The module also exposes
`WorkspaceDeletion.listFiles`, which returns the same file lists the deletion
would remove; the command's footprint<sup>G7</sup> reader uses it to print a stored-file
count in the dry run<sup>G6</sup>.

### 4.2 The deletion order is fixed by the subscription's RESTRICT foreign key and by snapshot files that only dashboard rows can locate

`deleteWorkspace` runs four steps, and the order is not a style choice.

```mermaid
%%{init: {'flowchart': {'wrappingWidth': 400}}}%%
flowchart TD
  S1["1. subscriptions row for the workspace<br/>revoke in Polar first, then delete the row"]
  S2["2. workspaces bucket<br/>remove every file under &lt;workspaceId&gt;/"]
  S3["3. published and<br/>published-private buckets<br/>remove dashboards/&lt;dashboardId&gt;/<br/>for each of the workspace's dashboards"]
  S4["4. workspaces row<br/>ON DELETE CASCADE removes every<br/>workspace-scoped row"]
  S1 --> S2 --> S3 --> S4
```

> *Steps 1 and 3 must precede step 4: the subscription row blocks the workspace
> delete, and the cascade in step 4 erases the dashboard ids step 3 needs to
> find the snapshot<sup>G5</sup> files.*

- **Step 1 before step 4:** `subscriptions.workspace_id` is
  `ON DELETE RESTRICT`, so the workspace row cannot be deleted while its
  subscription row exists. Polar<sup>G11</sup> is revoked<sup>G13</sup> before the row goes so billing
  stops even if a later step fails.
- **Step 3 before step 4:** a published dashboard snapshot<sup>G5</sup> is stored as
  `dashboards/<dashboardId>/...` in the `published` or `published-private`
  bucket, with no workspace id in the path. The only way to find a workspace's
  snapshots is through its `dashboards` rows, and `dashboards.workspace_id` is
  `ON DELETE CASCADE`, so step 4 deletes them.
- **Steps 2 and 3 are independent of each other.** They run in sequence only
  so a failure stops at a known point.

### 4.3 A failed Polar revoke or file removal stops the command's deletion but is only logged by the workspace delete route

The Polar<sup>G11</sup> revoke<sup>G13</sup> and the two Storage purges are cleanup steps<sup>G4</sup>: the workspace
can be deleted without them, at the cost of an orphaned file or a subscription
still billing in Polar. Each runs through `_runCleanup`:

**File: `shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts`**

```typescript {10-12,13-19}
async function _runCleanup<TResult>(
  options: Readonly<{
    ...
  }>,
): Promise<TResult> {
  try {
    return await options.run();
  } catch (error: unknown) {
    const { onCleanupFailure, workspaceId } = options.deleteOptions;
    if (onCleanupFailure === undefined) {
      throw error;
    }
    onCleanupFailure({
      step: options.step,
      workspaceId,
      polarSubscriptionId: options.polarSubscriptionId,
      error,
    });
    return options.fallback;
  }
}
```

| Caller | Passes `onCleanupFailure` | A failed revoke or purge |
| --- | --- | --- |
| Workspace delete route | Yes, `_logCleanupFailure` | Is logged with the workspace id and Polar<sup>G11</sup> subscription id, and the workspace row is still deleted. The user who clicked delete sees success. |
| `ava user delete` (§6) | No | Throws before the workspace row is deleted. The command stops, prints the failure, and a rerun retries the same workspace. |

The route keeps the lenient behavior it had: a user deleting their workspace
should not be refused because a Storage call failed, and the logged Polar<sup>G11</sup>
subscription id lets support finish a failed revoke<sup>G13</sup> by hand. The command is
strict because it promises that no file of the user is left, and it can make
that promise only if a failed purge stops it while the workspace row, and with
it the map from dashboards to snapshot<sup>G5</sup> paths, still exists. The
`subscriptions` and `workspaces` deletes are not cleanup: they throw in both
modes.

### 4.4 The extraction changes four behaviors of the workspace delete route, each fixing a case the old code handled silently

The four changes:

| Case | Before | Now |
| --- | --- | --- |
| A workspace with more than 1,000 stored files | One `remove()` call with every path, past the 1,000 paths per call that `STORAGE_REMOVE_LIMIT` records as the Storage API's limit. The returned error was not checked, so the files stayed. | Removals are sent in slices of at most 1,000 paths (`STORAGE_REMOVE_LIMIT`). |
| A workspace with more than 1,000 dashboards | The `dashboards` query returned at most 1,000 rows (PostgREST's<sup>G12</sup> `max_rows`), so later dashboards' snapshots stayed. | Dashboard ids are read in pages with `readAllRows` (§4.5). |
| A `storage.list()` page that fails | A missing page was read as the end of the listing, and whatever was listed so far was removed. | The listing throws. In the route that is logged as a failed purge and nothing from that step is removed. |
| A `remove()` call that returns an error | Ignored. | Thrown, so the route logs it. |

The third row trades partial cleanup for an explicit failure: a listing error
used to remove some files and silently leave the rest, and now removes none of
that step's files and logs it. Either way files are orphaned; now the log says
so.

### 4.5 `readAllRows` reads past PostgREST's 1,000-row cap

PostgREST<sup>G12</sup>, which serves every `supabase.from(...)` query, returns at most
`max_rows` rows (1,000 here) and cuts a longer result short without an error.
Any list with no fixed bound must therefore be read in pages.
`shared/db/supabase/readAllRows.ts` does that for any query the caller hands
it as a page reader:

**File: `shared/db/supabase/readAllRows.ts`**

```typescript {7-9,11-12}
async function _readRowsFrom<Row>(
  readPage: RowPageReader<Row>,
  fromRow: number,
): Promise<Row[]> {
  const { data } = await readPage(fromRow, fromRow + POSTGREST_MAX_ROWS - 1);
  const page = data ?? [];
  if (page.length < POSTGREST_MAX_ROWS) {
    return page;
  }
  // Each page starts where the previous one ended, so they run in sequence.
  const laterRows = await _readRowsFrom(readPage, fromRow + POSTGREST_MAX_ROWS);
  return [...page, ...laterRows];
}
```

A page shorter than 1,000 rows ends the read. Every caller orders by `id`,
because `.range()` pages over an unordered result can skip or repeat rows. The
workspace module uses it for dashboard ids, and the footprint<sup>G7</sup> readers in §5
use it for every list of rows whose length is unbounded, such as the
workspaces a user owns.

## 5. Before deleting, the command reads every row and file it would remove, and refuses when other people depend on the user's data

This strand is what makes the command safe to run in production: before
changing anything, it reads every row and file the deletion would touch and
decides whether deleting is allowed.

### 5.1 Rows that refer to a user are handled in four ways, set by their foreign key's `ON DELETE` action or by having no foreign key

A user's rows are found through the foreign keys that point at `auth.users`.
What happens to each row when the auth user<sup>G2</sup> is deleted is set by that foreign
key's `ON DELETE` action in `supabase/schemas/`, and the command's behavior is
a direct consequence of it:

| `ON DELETE` action | Examples | What the command does |
| --- | --- | --- |
| `cascade` | `user_profiles`, `workspace_memberships`, `tokens__google`, `comment_reactions`, `user_group_memberships` | Nothing. The final auth delete removes them. |
| `no action` or `restrict` | `workspaces.owner_id`; `owner_id` on datasets, dashboards, maps, concepts, data dictionaries, crosswalks; `individuals.assigned_to`; `subscriptions.subscription_owner_id` | These rows would make the auth delete fail. In a workspace the user owns<sup>G9</sup>, deleting the workspace removes them first. In anyone else's workspace, they block. |
| `set null` | `comments.author_user_id`, `activity_events.actor_user_id`, `connections.created_by`, `usage_analytics_events.user_id` | In someone else's workspace the row is that workspace's record and stays, with the user cleared. Analytics events are the exception: they are deleted explicitly (§6.2). |
| No foreign key | `resource_shares` rows with `principal_type = 'user'`, `workspace_invites` addressed to the user's email | Deleted explicitly by id, since nothing would remove them. |

One more reference has no foreign key the command can see: `storage.objects`
records who uploaded each file in `owner_id`, and Supabase Auth refuses to
delete a user who is still recorded as the uploader of any Storage file. §6.4
covers what happens then.

`UserFootprintReader.read` first lists the workspaces the user owns<sup>G9</sup>, from
`workspaces.owner_id`, and counts what each one holds.
`OtherWorkspaceFactsReader` then reads, for each `no action`, `restrict`, and
`set null` kind in the table above, plus workspace memberships and share
grants<sup>G15</sup>, the rows that name the user in workspaces the user does not own, which
the plan<sup>G10</sup> turns into blockers<sup>G3</sup> or counts. The other `cascade` rows are
not read. `UserFootprintReader` itself reads the invites to the user's email
and counts the analytics events.

### 5.2 A row in an owned workspace is deleted; the same row in another workspace blocks

The split between "owned" and "other" decides which rows the command deletes
and which it refuses on. For each kind of row
that would block the auth delete, `OtherWorkspaceFactsReader` reads the
`workspace_id` of every row naming the user, then drops the owned ones:

**File: `apps/ava-cli/src/UserCli/UserDeleteCli/UserFootprintReader/OtherWorkspaceFactsReader.ts`**

```typescript {8-10}
function _countPerOtherWorkspace(
  options: Readonly<{
    workspaceIds: readonly string[];
    ownedWorkspaceIds: ReadonlySet<string>;
  }>,
): WorkspaceRowCount[] {
  const rowsByWorkspaceId = makeBucketMap(
    options.workspaceIds.filter((workspaceId) => {
      return !options.ownedWorkspaceIds.has(workspaceId);
    }),
  );
  return [...rowsByWorkspaceId].map(([workspaceId, rows]) => {
    return { workspaceId, numRows: rows.length };
  });
}
```

The output is one count per other workspace, which is what a blocker<sup>G3</sup> needs to
name the workspace and say how many rows to move. For rows that only need a
total, such as comments the user wrote elsewhere, the reader asks PostgREST<sup>G12</sup>
for a count with no rows (`COUNT_ONLY`, a `head` request with
`count: "exact"`) and excludes owned workspaces<sup>G9</sup> in the query with
`not workspace_id in (...)`. A count is exact at any size, so those reads need
no paging.

`makeUserDeletionPlanFromFootprint` turns the footprint<sup>G7</sup> into blockers<sup>G3</sup>. It is a
pure function, and each blocker is either data someone else depends on or a
credential the deletion needs:

| Blocker | Fires when | Printed fix |
| --- | --- | --- |
| `sharedOwnedWorkspace` | An owned workspace<sup>G9</sup> has members other than the user. | Remove the members or transfer the workspace in the product. |
| `resourcesInOtherWorkspace` | The user owns datasets, dashboards, maps, concepts, data dictionaries, or crosswalks in someone else's workspace. | Transfer them to another member in that workspace's settings. |
| `assignedCasesInOtherWorkspace` | Cases (`individuals`) in someone else's workspace are assigned to the user. | Reassign them. |
| `billingOwnerOfOtherWorkspace` | The user is `subscription_owner_id` of someone else's workspace's subscription. | Resolve the subscription's owner. |
| `googleSheetsInOtherWorkspace` | A Google Sheets dataset in someone else's workspace reads through the user's Google token, whose deletion its foreign key forbids. | Reconnect or remove the dataset. |
| `missingPolarCredentials` | An owned workspace's<sup>G9</sup> subscription is billed through Polar<sup>G11</sup> and the env file lacks `POLAR_ACCESS_TOKEN`, or lacks a `POLAR_SERVER_TYPE` of `sandbox` or `production`. | Add them to the named env file. |

The first blocker<sup>G3</sup> is stricter than the foreign keys require. An owned
workspace<sup>G9</sup> with another member could be deleted without a foreign key error, since the other member's membership
cascades with it; the command refuses anyway, because that would delete a
teammate's workspace out from under them.

### 5.3 Worked example: a dry run for the seeded development user is blocked by the one other member of its workspace

The seed in `seed/SeedData.ts` gives the user `user@avandarlabs.com` one
workspace, "Avandar Labs", with a second member. On the shared local stack
this was captured from, the user also owned "Test workspace", which the seed
does not create. A dry run<sup>G6</sup> against that stack prints:

```text
Target: development (http://127.0.0.1:54321)
User: user@avandarlabs.com (46f848ca-231a-4b3a-811d-db5a31aa8df3)
  Created 2026-09-14, last signed in 2026-12-03
Will delete:
  Workspace "Avandar Labs" (2456f52d-...): datasets 5, dashboards 2, maps 1, concepts 1, data dictionaries 0, crosswalks 0, other members 1, stored files 5, native free subscription
  Workspace "Test workspace" (ce7e0a20-...): datasets 1, dashboards 1, maps 1, concepts 1, data dictionaries 0, crosswalks 0, other members 0, stored files 1, native free subscription
  Memberships in other workspaces: 0
  Share grants: 0
  Invites to this email: 0
  Analytics events: 160
  The account, its profiles, and its personal settings
Blocked:
  Workspace "Avandar Labs" (2456f52d-...) has 1 other member. Remove them or transfer the workspace in the product, then rerun.
```

The output is shortened here: workspace ids are truncated. "Native free subscription<sup>G8</sup>" means the workspace has a
subscription row with no Polar<sup>G11</sup> subscription id, so nothing is billed through
Polar; the other values printed are "subscription billed through Polar" and
"no subscription". The rest follows from the rules above. The resource counts on an owned
workspace<sup>G9</sup> line are every resource in that workspace, not only the user's,
because deleting the workspace removes all of them. "Test workspace" alone
would not block. "Avandar Labs" blocks only because of its other member, and
the command exits 1, so a script looping over many users sees it as not ready.

### 5.4 A test fails when a new foreign key to `auth.users` appears

The handling table in §5.1 is only correct while it lists every foreign key to
`auth.users`. A new table with an unhandled `no action` foreign key would make
the auth delete fail in production, and one with `set null` would leave rows
behind. The local-stack suite (§8) therefore reads every such foreign key in
the `public` schema from the Postgres catalog and fails when one is missing
from the suite's own list, `USER_ID_COLUMNS` in `userDeleteFixtures.ts`.
Adding a table that references users now fails this test until whoever adds
it lists the column, which prompts the decision. Listing it does not change
what the command does: the suite's leftover check then counts that column
after each deletion, and catches a missed case only when a test creates a row
there. The test reduces the risk rather than closing it.

## 6. Deletion runs in a fixed order, stops at the first failure, and a rerun finishes it

This strand covers what happens after the plan<sup>G10</sup> has no blockers<sup>G3</sup> and the
operator has confirmed: the steps, their order, and what a failure leaves.

### 6.1 The deletion is a sequence of separate commits, not a transaction

The deletion touches four systems: Postgres through PostgREST<sup>G12</sup>, the Storage
API, Polar<sup>G11</sup>, and the Supabase Auth admin API. No transaction spans them, so the
command runs them as separate commits. `UserDeletion.makeStepsFromPlan` builds a
list of steps and `UserDeletion.runSteps` runs them one at a time, stopping at
the first that throws:

**File: `apps/ava-cli/src/UserCli/UserDeleteCli/UserDeletion/UserDeletion.ts`**

```typescript {10-17}
export const UserDeletion = {
  ...
  runSteps: async (
    steps: readonly UserDeletionStep[],
  ): Promise<UserDeletionResult> => {
    const completedStepLabels: string[] = [];
    for (const step of steps) {
      try {
        // Sequential: the auth delete needs every owned workspace gone.
        await step.run();
      } catch (error: unknown) {
        return {
          status: "failed",
          completedStepLabels,
          failedStep: { kind: step.kind, label: step.label },
          errorMessage: _getErrorMessage(error),
        };
      }
      completedStepLabels.push(step.label);
    }
    return { status: "deleted", completedStepLabels };
  },
};
```

Every step is safe to repeat: deleting rows that are already gone deletes
nothing, and the Polar revoker<sup>G13</sup> treats an already revoked subscription as done
(§6.3). A rerun also starts over from a fresh footprint<sup>G7</sup>, so a workspace a
failed run already deleted is no longer in the plan<sup>G10</sup>. Together these are what
let "Rerun the same command to finish" be the only recovery instruction.

```mermaid
stateDiagram-v2
  [*] --> Resolving
  Resolving --> NotFound: no user has that email or id
  Resolving --> Planned: footprint read, plan built
  Planned --> Blocked: any blocker
  Planned --> DryRunDone: --dry-run, no blocker
  Planned --> Confirming: no blocker, not a dry run
  Confirming --> Declined: prompt answered No
  Confirming --> NeedsYes: no terminal and no --yes
  Confirming --> Running: --yes, or<br/>prompt answered Yes
  Running --> Deleted: every step finished
  Running --> Stopped: a step threw
  Stopped --> Resolving: rerun the same command
  NotFound --> [*]
  Blocked --> [*]
  DryRunDone --> [*]
  Declined --> [*]
  NeedsYes --> [*]
  Deleted --> [*]
```

> *Only `Running` changes data, and `Stopped` is the one state that leaves a
> partial deletion; a rerun re-enters at `Resolving` with whatever is left.*
>
> **Diagram key**
>
> | | |
> | --- | --- |
> | **Resolving** | Looking up the user id for `--email` or `--id`. |
> | **NeedsYes** | Refused because there is no terminal to prompt in and `--yes` was not passed. |
> | **Stopped** | A deletion step threw; earlier steps stay done. |
> | **Exit 0** | `DryRunDone`, `Declined`, `Deleted`. |
> | **Exit 1** | `NotFound`, `Blocked`, `NeedsYes`, `Stopped`. |

### 6.2 The step order: owned workspaces, then account rows, then the auth user

| Order | Step | Why it is in this position |
| --- | --- | --- |
| 1 | Delete each owned workspace<sup>G9</sup> through `WorkspaceDeletion.deleteWorkspace`, in strict mode<sup>G17</sup> (§4.3) | `workspaces.owner_id` and every resource's `owner_id` are `no action`, so the auth delete fails while any of them exists. |
| 2 | Delete the user's share grants<sup>G15</sup>, the `resource_shares` rows with `principal_type = 'user'` | No foreign key would remove them. |
| 3 | Delete `workspace_invites` addressed to the user's email, by the ids the footprint<sup>G7</sup> read | No foreign key would remove an invite that has no `user_id` yet. The read matches the email with `ilike` and then compares the whole address, ignoring case, because `ilike` treats `_` and `%` in an address as wildcards. |
| 4 | Delete the user's `usage_analytics_events` rows | The foreign key is `set null`, so the auth delete would keep the rows with a blank user id. Views that count users, such as `analytics.active_users`, already skip a blank id, but views that count events, such as `analytics.chat_health` and `analytics.plan_movement`, would still count those rows. Deleting them first removes the user's events from both kinds. |
| 5 | Delete the auth user<sup>G2</sup> with `auth.admin.deleteUser` | Last, because steps 1 to 4 must be done for it to succeed and leave nothing behind. Its cascade removes profiles, memberships elsewhere, Google tokens, and personal settings. |

Steps 2 to 4 have no order among themselves; only their position before step 5
matters.

### 6.3 The function that cancels a Polar subscription treats a "not found" or "already canceled" answer from Polar as success

`createPolarSubscriptionRevoker` returns a function that cancels a Polar<sup>G11</sup>
subscription immediately through the Polar SDK's `subscriptions.revoke`. A
rerun usually never calls Polar for a revoked<sup>G13</sup> subscription, because the
`subscriptions` row is deleted right after the revoke and the rerun finds no
row. The tolerance covers the run that revoked a subscription and then
failed before that row was deleted: without it, the rerun would call Polar
again, get an error, and stop at the same step on every rerun:

**File: `apps/ava-cli/src/UserCli/UserDeleteCli/createPolarSubscriptionRevoker/createPolarSubscriptionRevoker.ts`**

```typescript {1-4,11,13-19}
const ALREADY_REVOKED_ERROR_NAMES: ReadonlySet<string> = new Set([
  "ResourceNotFound",
  "AlreadyCanceledSubscription",
]);

export function createPolarSubscriptionRevoker(
  options: Readonly<{ getSubscriptionsApi: () => PolarSubscriptionsApi }>,
): (polarSubscriptionId: string) => Promise<void> {
  return async (polarSubscriptionId) => {
    try {
      await options.getSubscriptionsApi().revoke({ id: polarSubscriptionId });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        ALREADY_REVOKED_ERROR_NAMES.has(error.name)
      ) {
        return;
      }
      throw error;
    }
  };
}
```

The SDK client is built inside the call, through `getSubscriptionsApi`, not
when the command starts. A user with no Polar<sup>G11</sup>-billed subscription therefore
never needs Polar credentials, and the `missingPolarCredentials` blocker<sup>G3</sup> in
§5.2 catches the user who does before anything is deleted. The same tolerance
also makes local runs work: `.env.development` points Polar at its sandbox,
where a local subscription row with a made-up Polar id comes back as not
found. The seed itself creates no Polar-billed subscription.

### 6.4 A file the user uploaded into someone else's workspace stops the last step

Supabase Auth refuses to delete a user who is still recorded as the uploader
(`storage.objects.owner_id`) of any Storage file. Files in the user's own
workspaces are gone by step 5, but a file the user uploaded
into a workspace someone else owns is not, and the service-role API cannot
read `storage.objects.owner_id` without a migration, so the footprint<sup>G7</sup> cannot
check for it. When the auth delete fails, the command adds a line naming that
cause:

**File: `apps/ava-cli/src/UserCli/UserDeleteCli/UserDeletionText/UserDeletionText.ts`**

```typescript {7-13}
export const UserDeletionText = {
  ...
  makeLinesFromResult: (result: UserDeletionResult): string[] => {
    ...
    return [
      `Stopped at "${result.failedStep.label}": ${result.errorMessage}`,
      ...(result.failedStep.kind === "deleteAuthUser"
        ? [
            "Supabase refuses to delete a user who still owns Storage " +
              "objects, such as a file they uploaded into someone else's " +
              "workspace. Remove those files, then rerun.",
          ]
        : []),
      ...doneLines,
      "Rerun the same command to finish.",
    ];
  },
};
```

By that point the user's own workspaces are already deleted. That is the cost
of finding this case late rather than with a migration, and it is the one
known path to a partial deletion that a rerun alone cannot finish.

## 7. Nothing is deleted until the target, the flags, and the confirmation are all checked

This strand covers the checks between typing the command and the first
deletion, which guard against deleting from the wrong database or with a
mistyped flag.

### 7.1 Exit codes are designed for a loop over many users

`runUserDelete` returns the exit code, and `UserDeleteCli` sets it:

| Exit | When |
| --- | --- |
| 0 | The user was deleted; a dry run<sup>G6</sup> found no blocker<sup>G3</sup>; the prompt was declined. |
| 1 | No user matches; anything blocks, in a dry run<sup>G6</sup> too; an option is invalid; the prompt is needed but there is no terminal; a step failed. |

A dry run<sup>G6</sup> that finds a blocker<sup>G3</sup> exits 1 rather than 0. That lets the runbook
(§9) dry run every approved id in a shell loop and print `NOT READY` for each
one that would not delete, before deleting any.

### 7.2 Confirmation: a prompt in a terminal, `--yes` otherwise

**File: `apps/ava-cli/src/UserCli/UserDeleteCli/runUserDelete/runUserDelete.ts`**

```typescript {10-13}
async function _getConfirmation(
  options: Readonly<{
    isYes: boolean;
    dependencies: RunUserDeleteDependencies;
  }>,
): Promise<Confirmation> {
  if (options.isYes) {
    return "confirmed";
  }
  if (!options.dependencies.isInteractive()) {
    return "noTerminal";
  }
  return (await options.dependencies.confirm()) ? "confirmed" : "declined";
}
```

Confirmation is asked only after the plan<sup>G10</sup> has printed and only when nothing
blocks, so the operator always answers with the full plan on screen. The
prompt, "Delete this user and everything above? This cannot be undone.",
starts with the cursor on **No**, so pressing Enter without moving declines;
Esc declines too. In a terminal it renders as:

```text
Delete this user and everything above? This cannot be undone.
↑/↓ or j/k to move, Enter to choose, Esc to cancel
  Yes
› No
```

A run without a terminal, such as one in a shell loop reading
stdin from `/dev/null`, cannot be prompted, so it refuses unless `--yes` was
passed.

### 7.3 A misspelled flag is refused instead of ignored

Acclimate<sup>G1</sup>, the CLI framework `ava` is built on, drops options it does not
know. Without a guard, `--dryrun` would be ignored and the command would run a
real deletion. `UserDeleteCli.ts` defines a help spec, `UserDeleteHelp`,
which `UserCli` lists in `USER_COMMAND_HELP_SPECS`, and `main.ts` passes that
list to `CommandHelp.processArgv`, which runs before any env
file is loaded and refuses an unknown flag with the help text and exit 1. The
same check refuses `--prod`, the old script's flag, as an unknown option; the
target is chosen only with `--env production`.

### 7.4 The target database is printed first

The first line of every run that gets past the option and env checks names
the env the invocation loaded (`development` for `.env.development`) and the
Supabase API URL from it, and a production run adds a warning:

```text
Target: production (<VITE_SUPABASE_API_URL from .env.production>)
WARNING: this deletes data from the PRODUCTION database.
```

Without `--env`, `ava` loads `.env.development`, the local stack. It loads
only that one file, whose values override any the shell already set, and
merges in no other env file. The command then reads `VITE_SUPABASE_API_URL`
and `SUPABASE_SERVICE_ROLE_KEY`, so a run without `--env` targets whatever
`.env.development` names. The one way around that is a variable the file
omits and the shell supplies.

## 8. A local-stack suite deletes real users and checks nothing of them is left

This strand is how the rules in §5 and §6 are tested against a real database
rather than fakes.

`userDelete.integration.supabase.test.ts` runs under its own
`vitest.supabase.config.ts`, through
`pnpm --filter @avandar/ava-cli test:supabase`, and the default ava-cli test
config excludes `*.supabase.test.ts` so the ordinary unit run needs no stack.
Each test creates its own users with unique `@example.com` addresses, never a
seeded user, and removes what is left in `afterEach`. It calls
`runUserDelete` through `createUserDeleteDependencies` with the real reader
and steps, faking only Polar<sup>G11</sup> (the revoke<sup>G13</sup> and the credentials check) and the
terminal. After a deletion it counts the user's rows in every column of
`USER_ID_COLUMNS`, in `auth.users`, in `resource_shares`, and in
`workspace_invites` by email; counts Storage files still recorded as uploaded
by the user, in any bucket; and lists files left under the test's workspace
and dashboard paths in the `workspaces`, `published`, and `published-private`
buckets.

The suite deletes users, so its setup file refuses to run unless both
`SUPABASE_URL` and `SUPABASE_POSTGRES_URL` in `.env.development` point at
`127.0.0.1` or `localhost`. The fixture uploads its stored file with the
fixture user's own session, so Storage records that user as the owner; the
auth delete succeeding is then the evidence that the workspace deletion
removed the file first (§6.4).

## 9. The production runbook replaces `pnpm db:delete-user`

This strand is the operator procedure. It changes no code path above, and is
here because it is how the command is meant to be used in production.

`docs/user-deletion.md` is the runbook, and agents never run its production
steps. It covers, in order: building `ava` from the checkout; a database
backup with `supabase db dump`, once before a batch rather than per user; a dry
run<sup>G6</sup> of every id in the spam sweep's<sup>G16</sup> list of approved user ids, `approved-user-ids.txt`; the same loop
with `--yes`; and restoring the backup into a scratch project after a mistaken
deletion. The backup is a manual step rather than part of the command because
the command talks to production only through the service-role HTTP API, has
no Postgres connection to dump from, and a per-user export could not restore
Storage files or a Polar<sup>G11</sup> subscription anyway. The runbook states that limit.

`scripts/db/delete-user/` and its `db:delete-user` package script are removed,
along with `scripts/utils/loadProductionEnv.ts`, whose only caller was that
script. `makePolarSdkFromEnv`, which the Polar revoker<sup>G13</sup> needs, is moved out
of `createPolarCliClient` unchanged, so the `ava polar` commands and the new
Polar revoker (§6.3) build the Polar<sup>G11</sup> SDK client the same way.

## 10. Interface changes

No screen in the web app changes; deleting a workspace from its settings
behaves as before, with the differences in §4.4 showing up in Storage and in
the edge function's logs, not on screen. The new
interface is the command's terminal output, quoted here from runs against the
local stack. §5.3 shows a blocked dry run<sup>G6</sup>.

A successful deletion of a user with no workspace, with the email replaced
by the one Appendix A uses and the user id truncated:

```text
Target: development (http://127.0.0.1:54321)
User: review-delete-1@example.com (61ac900b-...)
  Created 2026-12-16, last signed in 2026-12-16
Will delete:
  Memberships in other workspaces: 0
  Share grants: 0
  Invites to this email: 0
  Analytics events: 3
  The account, its profiles, and its personal settings
Deleted the user.
  Done: Delete the user's share grants
  Done: Delete invites to the user's email
  Done: Delete the user's analytics events
  Done: Delete the auth user
```

The same run without `--yes` in a terminal shows the prompt in §7.2, and
choosing **No** prints `Nothing was deleted.` with exit 0. Without `--yes` and
without a terminal it stops after the plan<sup>G10</sup> with
`Pass --yes to delete without a prompt.` and exit 1. A misspelled flag prints
the help followed by:

```text
❌ ava user delete: Unknown option --dryrun.
  ⚠️ Run `ava user delete --help` for the options it accepts.
```

## 11. Decisions

- **The command refuses, rather than deletes or transfers, when the user owns
  data in someone else's workspace or owns a workspace with other members.**
  Deleting a teammate's dataset can break dashboards built on it, and the spam
  accounts this is for never hit the case. Transferring the data instead is
  tracked as Linear issue AVA-810; real users asking to be deleted would be the
  evidence to build it.
- **All deletion logic runs in TypeScript through the service-role API, with
  no database function and no migration.** Several steps are HTTP calls
  (Storage, Polar<sup>G11</sup>, Auth admin), so a Postgres function could not hold them,
  and avoiding a migration let the command ship without a production schema
  deploy. A need for the database rows to go in one transaction would reverse
  this.
- **When a Polar<sup>G11</sup> revoke<sup>G13</sup> or a Storage file removal fails, the workspace delete
  route logs it and carries on, while `ava user delete` stops, chosen by
  whether the caller passes `onCleanupFailure`.** One policy for both was
  rejected: strict would refuse a user's own workspace deletion over a Storage
  error, and lenient would break the command's promise that no file is left.
  Logs showing route purges failing often enough to orphan many files would be
  the evidence to make the route strict too.
- **A failure stops the run, and every step is written to be repeated.**
  Rollback was rejected because no transaction spans Postgres, Storage, Polar<sup>G11</sup>,
  and Auth; idempotent steps plus a fresh footprint<sup>G7</sup> on every run make a rerun
  the recovery. A step that cannot be repeated safely would break this.
- **The user's analytics events are deleted explicitly before the auth user<sup>G2</sup>.**
  Relying on the `set null` foreign key was rejected because it keeps the rows
  with a blank user id, which event-counting views still count. Keeping
  anonymized events for product metrics would reverse it.
- **The database backup is a documented manual step, taken once before a
  batch of deletions.** A per-user export inside the command was rejected: the
  command has no Postgres connection to production, and the export could not
  restore files or billing. Deleting users one at a time outside a batch would
  make a per-user export worth revisiting.
- **Users are named by `--email` or `--id`, and production is chosen with the
  CLI's existing `--env production`.** Email alone was rejected because the
  spam sweep<sup>G16</sup> exports user ids, and a `--prod` flag was rejected because `ava`
  already chooses every target with `--env` and refuses the old `--prod` style.
- **The command registers a help spec so an unknown flag is refused.**
  Leaving Acclimate's<sup>G1</sup> default was rejected because it drops unknown options,
  so a misspelled `--dryrun` would run a real deletion (§7.3).
- **A `--dry-run` that finds anything that would stop the deletion exits 1.** Exiting 0 for every completed
  dry run<sup>G6</sup> was rejected because the runbook's loop needs the exit code alone to
  flag each id that would not delete (§7.1).

## 12. Deliberately not handled

- **The Polar<sup>G11</sup> customer record.** The command revokes<sup>G13</sup> subscriptions and leaves
  the customer, as the product's workspace route does;
  `ava polar customer remove --email <email>` removes it.
- **Files the user uploaded into other people's workspaces.** Not checked
  before the run (§6.4).
- **Rows the auth delete cascades in other people's workspaces that the plan<sup>G10</sup>
  does not list.** The user's comment reactions, mentions of the user, invites
  the user sent, and group memberships are removed by the auth delete's
  cascade without a line in the printed plan.
- **Transferring the user's data instead of refusing.** Tracked as Linear
  issue AVA-810.
- **Batch mode.** The runbook loops over ids with one invocation per user.

## 13. Open questions

1. A user who uploaded a file into someone else's workspace has their own
   workspaces deleted before the auth delete fails on that file (§6.4). Is
   that acceptable for the spam sweep<sup>G16</sup>, or should the command check
   `storage.objects` up front, which would need a migration to expose it?
2. The printed plan<sup>G10</sup> does not list reactions, mentions, sent invites, or group
   memberships in other workspaces, which the auth delete removes (§12).
   Should "Will delete" count them, given reactions and invites are visible to
   other people?
3. In the route, a failed `storage.list()` page now skips that whole purge
   step instead of removing what it had listed (§4.4). Is logging and
   removing nothing the behavior you want for a user-facing workspace
   deletion?
4. No test fails if the analytics deletion step (§6.2, step 4) is removed: the
   suite's leftover check counts `usage_analytics_events.user_id`, which the
   `set null` foreign key also brings to zero, and its daily-active-users check
   reads a view that already skips a blank user id. Should the suite assert
   that the fixture's event rows are gone by id?

<div style="page-break-before: always"></div>

## Appendix A. Manual testing

<small>

1. Confirm `ava supabase status` says the worktree uses the shared local stack.
   That is enough: the change adds no migration, schema, seed, or config
   change, so the standard seed data is all the tests need and no
   `ava supabase switch` or database reset is involved.

   ```sh
   ava supabase status
   ```

2. Build this branch's CLI bundle without repointing the `ava` symlink other
   checkouts use, and define a helper that runs it.

   ```sh
   pnpm --filter @avandar/ava-cli build
   ava_branch() { node apps/ava-cli/dist/main.cjs "$@"; }
   ```

3. Print the help. The usage line lists `--email`, `--id`, `--dry-run`, and
   `--yes`.

   ```sh
   ava_branch user delete --help
   ```

4. Dry run<sup>G6</sup> the seeded user, `TEST_USER_EMAIL` in `seed/SeedData.ts`. Expect
   output shaped like §5.3: a line for the seeded workspace "Avandar Labs" with
   its counts, plus a line for any other workspace the user owns<sup>G9</sup> on your stack,
   a **Blocked:** line for "Avandar Labs" having 1 other member, and `exit=1`.

   ```sh
   ava_branch user delete --email user@avandarlabs.com --dry-run; echo "exit=$?"
   ```

5. Pass a misspelled flag, then the old `--prod` flag. Each prints the help,
   then `Unknown option --dryrun.` or `Unknown option --prod.`, and exits 1.
   - **Before this change:** `pnpm db:delete-user` accepted `--prod` and
     targeted production.
   - **Now:** production needs `--env production`, and an unknown flag never
     runs.

   ```sh
   ava_branch user delete --email user@avandarlabs.com --dryrun; echo "exit=$?"
   ```

   ```sh
   ava_branch user delete --email user@avandarlabs.com --prod; echo "exit=$?"
   ```

6. Check the argument and lookup errors: `Pass exactly one of --email and
   --id.`, then `No user with email "nobody-xyz@example.com".`, each with
   `exit=1`.

   ```sh
   ava_branch user delete --email a@example.com --id 123 --dry-run; echo "exit=$?"
   ```

   ```sh
   ava_branch user delete --email nobody-xyz@example.com --dry-run; echo "exit=$?"
   ```

7. Create a throwaway user on the local stack. Use any password.

   ```sh
   pnpm db:create-user review-delete-1@example.com '<any-password>'
   ```

8. Run without a terminal and without `--yes`. Expect the plan<sup>G10</sup>, then
   `Pass --yes to delete without a prompt.`, and `exit=1`.

   ```sh
   ava_branch user delete --email review-delete-1@example.com < /dev/null; echo "exit=$?"
   ```

9. Run in an interactive terminal without `--yes`. The prompt reads:

   > Delete this user and everything above? This cannot be undone.

   with **No** selected. Choose **No**: expect `Nothing was deleted.` and
   `exit=0`.

   ```sh
   ava_branch user delete --email review-delete-1@example.com; echo "exit=$?"
   ```

10. Delete with `--yes`. Expect the output in §10 ending with
    `Done: Delete the auth user`, and `exit=0`. Run it again: it prints
    `No user with email ...` and exits 1.

    ```sh
    ava_branch user delete --email review-delete-1@example.com --yes < /dev/null; echo "exit=$?"
    ```

11. The workspace-owner, Polar<sup>G11</sup>, and blocker<sup>G3</sup> cases have no quick setup by hand.
    Run the local-stack suite, which creates its own users, workspaces with a
    stored file and a dashboard snapshot<sup>G5</sup>, and a fake Polar subscription. A pass
    is 8 passing tests.

    ```sh
    pnpm --filter @avandar/ava-cli test:supabase
    ```

12. Run the unit tests for the command and for the shared module. The
    shared module's tests cover the route fixes in §4.4 that are slow to set up
    by hand: removals past 1,000 files and a dashboard past the 1,000-row cap.

    ```sh
    pnpm test:ava-cli
    ```

    ```sh
    pnpm test:frontend shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.test.ts
    ```

13. Check that the product's workspace deletion still works through the
    refactored route, with its existing end-to-end spec on its own. The local
    edge runtime must serve this branch's `supabase/functions/` for this to
    test the new route.

    ```sh
    pnpm test:e2e workspace-delete.spec.ts
    ```

</small>

<div style="page-break-before: always"></div>

## Appendix B. Glossary

<small>

| Term | Meaning |
| --- | --- |
| **G1** Acclimate | The command-line framework the `ava` developer command is built on. It silently drops options it does not know, which is why the command adds its own check for misspelled flags. |
| **G2** Auth user | A person's login account in Supabase Auth, the sign-in service. Deleting it is the command's last step, and its cascades remove the person's profiles, memberships, and personal settings. |
| **G3** Blocker | A reason the command will not delete a user: data someone else depends on, or a credential the deletion needs. Each blocker prints the action that clears it. |
| **G4** Cleanup step | A part of deleting a workspace that the workspace row's deletion does not need: revoking<sup>G13</sup> its Polar<sup>G11</sup> subscription and removing its stored files and dashboard snapshots<sup>G5</sup>. |
| **G5** Dashboard snapshot (snapshot) | The stored copy of a published dashboard that people who follow its share link see. Its files sit in the `published` or `published-private` Storage bucket under the dashboard's id, with no workspace id in the path. |
| **G6** Dry run | A run with `--dry-run`. It reads and prints the plan<sup>G10</sup>, including any blockers<sup>G3</sup>, and changes nothing. |
| **G7** Footprint | Everything one user owns or appears in, read before anything is deleted: owned workspaces<sup>G9</sup> and their contents, rows in other people's workspaces, share grants<sup>G15</sup>, invites to the user's email, and analytics events. |
| **G8** Native free subscription | A workspace's subscription row that has no Polar<sup>G11</sup> subscription id, so nothing is billed through Polar. |
| **G9** Owned workspace (workspace the user owns, workspaces the user owns) | A workspace whose owner is the user. Deleting the user deletes the whole workspace and everything in it, which is why the command refuses while the workspace has other members. |
| **G10** Plan | What the command prints before deleting: what it will delete, what stays with the user cleared, and any blockers<sup>G3</sup>. Built from the footprint<sup>G7</sup>. |
| **G11** Polar | The billing provider the product uses for paid subscriptions. |
| **G12** PostgREST | The service that answers every `supabase.from(...)` query. It returns at most 1,000 rows per request and cuts a longer result short without an error. |
| **G13** Revoke (revoker, Polar revoker) | To cancel a Polar<sup>G11</sup> subscription immediately. The Polar revoker is the function that does this for one subscription id. |
| **G14** Service-role key | The Supabase project key with full access, which bypasses row-level security. The command and the workspace delete route each build a client with it. |
| **G15** Share grant | A row that gives one user access to one dashboard, dataset, or other resource. No foreign key removes it, so the command deletes the user's grants itself. |
| **G16** Spam sweep | The planned cleanup of spam signup accounts in production. It exports the user ids approved for deletion, which the runbook loops over. |
| **G17** Strict cleanup (strict mode, lenient cleanup) | Two ways a caller of the shared module treats a failed cleanup step<sup>G4</sup>. Lenient logs it and still deletes the workspace row, as the route does; strict throws before the row is deleted, as the command does. |

</small>
