# `ava user delete` design

- **Roadmap:** M2 of
  [the signup hygiene roadmap](../roadmaps/2026-12-07-signup-hygiene-roadmap.md).
- **Status:** Approved design, not yet implemented. Pablo settled decisions
  A1 to A4 on 2026-12-15.
- **Schema change:** None. No migration, so the branch stays on the shared
  local `avandar` stack and needs no `ava supabase switch`.

## Outcome

One command deletes one user and everything that belongs to them, or refuses
with the reason it cannot. It replaces `pnpm db:delete-user`, which deletes
only the auth row and so fails for anyone who owns a workspace or a resource.

## Command

```text
ava user delete --email <email> [--dry-run] [--yes] [--env <name>]
ava user delete --id <user-id>  [--dry-run] [--yes] [--env <name>]
```

| Option | Meaning |
| --- | --- |
| `--email <email>` | The user to delete, by email. Exactly one of `--email` and `--id` is required. |
| `--id <user-id>` | The user to delete, by auth user id. This is what the spam sweep's `approved-user-ids.txt` holds. |
| `--dry-run` | Print the plan, including anything that blocks, and change nothing. |
| `--yes` | Delete without the confirmation prompt. Required when stdin is not a terminal. |
| `--env <name>` | The CLI's existing global option. Absent, the command reads `.env.development`, the local stack. `--env production` targets production. |

The CLI already refuses `--prod` with "`--prod` was replaced by `--env`. Pass
`--env production` instead." (`apps/ava-cli/src/AvaEnv/AvaEnv.ts`), so the
roadmap's `--prod` becomes `--env production` (decision A1).

The command registers a `CommandHelpSpec`, so `--help` prints its usage and an
unknown flag is refused. Without one, Acclimate silently drops unknown flags,
and a typo such as `--dryrun` would run a real deletion.

### Environment variables

Read from the one env file the invocation loads, through `AvaEnv.requireVar`:

| Variable | When |
| --- | --- |
| `VITE_SUPABASE_API_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Always. `.env.development`, `.env.staging`, and `.env.production` all have both. |
| `POLAR_ACCESS_TOKEN`, `POLAR_SERVER_TYPE` | Only when an owned workspace has a Polar-billed subscription. `.env.production` has neither today, so such a user is blocked until Pablo adds them. |

### Exit codes

| Code | When |
| --- | --- |
| 0 | The user was deleted. A dry run found nothing blocking. The confirmation prompt was declined, so nothing changed. |
| 1 | The user does not exist. Something blocks, in a dry run or a real run. Arguments are invalid. A prompt is needed but stdin is not a terminal. Any step failed. |

A dry run that exits 1 on a blocker lets the spam sweep check every approved id
before deleting any.

### Output

1. The target: env name and Supabase API host, with a warning line when the
   env is `production`.
2. The user: id, email, created date, last sign-in date. The spam sweep doc
   warns that an account can become active after the report is written, so
   the last sign-in is shown before anything is deleted.
3. What will be deleted: each owned workspace with its counts of datasets,
   dashboards, maps, concepts, data dictionaries, crosswalks, other members,
   stored files, and its subscription. Then memberships in other workspaces,
   share grants, invites to the user's email, and analytics events.
4. What stays with the user cleared: comments, activity events, and similar
   rows in other people's workspaces, by count. Shown only when nonzero.
5. What blocks, one line per reason with the fix, when anything does.
6. After a real run, the summary of what was deleted.

## What gets deleted

Every foreign key to `auth.users` in `supabase/schemas/`, and how the command
handles it. "Owned workspaces" means workspaces whose `owner_id` is the user.

| Rows | Foreign key | Handling |
| --- | --- | --- |
| `workspaces.owner_id` | no action | Each owned workspace is deleted through the product's workspace-deletion path (see [the shared module](#shared-workspace-deletion-module)). Its rows cascade: datasets, dashboards, maps, concepts, data dictionaries, crosswalks, connections, individuals, comments, activity, shares, invites, memberships, profiles, and analytics events scoped to it. |
| `subscriptions.subscription_owner_id` | restrict | Deleted with its workspace, after the Polar subscription is revoked. One on a workspace the user does not own blocks. |
| `datasets`, `dashboards`, `maps`, `concepts`, `data_dictionaries`, `crosswalks` `.owner_id`, and `owner_profile_id` to `user_profiles` | no action | In owned workspaces, cascade. In anyone else's workspace, blocks (decision A2). |
| `individuals.assigned_to` | no action | In owned workspaces, cascade. In anyone else's workspace, blocks: the workspace should reassign the case. |
| `datasets__google_sheets.google_account_id` to `tokens__google` | no action | In owned workspaces, cascade before the token goes. A Google Sheets dataset in anyone else's workspace that reads through the user's Google connection blocks. |
| `user_profiles`, `workspace_memberships`, `user_groups__memberships`, `tokens__google`, `dexie_dbs`, `user_nux_progress`, `comment_reactions`, `comment_mentions`, `workspace_invites.invited_by`, `workspace_invites.user_id` | cascade | Removed by the auth delete. |
| `comments.author_user_id`, `activity_events.actor_user_id`, `comment_revisions.revised_by_user_id`, `connections.created_by`, `plugin_installations.installed_by`, `plugin_content_imports.imported_by`, `plugin_data_slot_bindings.bound_by` | set null | In owned workspaces, cascade. In anyone else's workspace, the row is that workspace's record: it stays and the user is cleared, as the foreign key intends. Counted in the plan. |
| `usage_analytics_events.user_id` | set null | Deleted by user id as the step before the auth delete, because the foreign key would otherwise blank the id and leave the rows behind. |

References with no foreign key:

| Rows | Handling |
| --- | --- |
| `resource_shares` with `principal_type = 'user'` and the user's id | Deleted. They are the user's access grants. |
| `workspace_invites` addressed to the user's email with `user_id` null | Deleted, matching the email case-insensitively. |
| `storage.objects` the user uploaded | Files under owned workspaces go with the workspace. Supabase refuses to delete an auth user who still owns Storage objects, so a file the user uploaded into someone else's workspace makes the auth delete fail. The service-role API cannot read `storage.objects.owner_id` without a migration, so this is not checked ahead. The failure is reported with that cause named (see [Errors](#errors)). |

Supabase Auth removes the user's identities, sessions, and refresh tokens with
the auth row.

### Analytics views

Every view in `supabase/schemas/91.analytics_view__*.sql` counts users from
`usage_analytics_events.user_id` and filters out null ids. Deleting the user's
events by id removes them from every view. An event written in the moment
between that step and the auth delete would keep its row with a null user id,
which no view counts. This gap is accepted: the target accounts are dormant.

### Not deleted

- The Polar customer record. The product's workspace path revokes the
  subscription and leaves the customer, and so does this command.
  `ava polar customer remove --email <email>` already removes a customer.
- Rows in other people's workspaces that clear the user's id rather than
  belong to the user, listed above.

## What blocks

The command reads everything first and refuses before changing anything when
any of these hold. A dry run lists the same reasons.

| Blocker | Fix printed |
| --- | --- |
| An owned workspace has members other than the user. | Remove the members or transfer the workspace in the product, then rerun. |
| The user owns datasets, dashboards, maps, concepts, data dictionaries, or crosswalks in a workspace someone else owns. | Transfer them to another member in that workspace's settings, then rerun. |
| The user is assigned cases in a workspace someone else owns. | Reassign the cases, then rerun. |
| The user is the billing owner of a subscription on a workspace someone else owns. | Resolve the subscription's owner, then rerun. |
| A Google Sheets dataset in a workspace someone else owns reads through the user's Google connection. | Reconnect or remove that dataset, then rerun. |
| An owned workspace has a Polar-billed subscription and the env file lacks `POLAR_ACCESS_TOKEN` or `POLAR_SERVER_TYPE`. | Add them to the env file the message names, then rerun. |

The first two are decision A2. The spam sweep's targets are solo accounts, so
none of these should fire for them.

## Order of deletion

1. For each owned workspace, through the shared workspace-deletion module:
   1. Revoke the Polar subscription, when there is one, then delete the
      `subscriptions` row.
   2. Remove the workspace's files in the `workspaces` bucket under
      `<workspaceId>/`.
   3. Remove the snapshot files under `dashboards/<dashboardId>/` in the
      `published` and `published-private` buckets for the workspace's
      dashboards. This must precede the workspace row, because the cascade
      drops the dashboards that map snapshot paths to the workspace.
   4. Delete the workspace row, which cascades.
2. Delete the user's share grants in other workspaces.
3. Delete invites addressed to the user's email.
4. Delete the user's `usage_analytics_events` rows.
5. Delete the auth user, a hard delete.

The command stops at the first failure, prints which steps finished, and exits
1. Every step is idempotent, so rerunning the same command completes a partial
deletion. A revoke that Polar answers with "not found" or "already canceled"
counts as done, so a rerun does not stall on a subscription the first run
already revoked.

## Confirmation and backup

- **Prompt:** after printing the plan, the command asks "Delete this user and
  everything above? This cannot be undone." with "No" selected, using
  `TerminalMenu.confirm`. `--yes` skips it. Without a terminal and without
  `--yes`, it exits 1 with "Pass --yes to delete without a prompt." A declined
  prompt exits 0 and changes nothing, as the old script did.
- **Backup:** a documented manual step, not part of the command. The spam
  sweep deletes many users in one sitting, so one backup before the batch
  beats one per user, and a per-user export could not restore Storage files
  or a Polar subscription anyway. The command has no Postgres connection to
  production, only the service-role API, so it could not take a real dump.

## Architecture

The deletion logic lives in TypeScript: in the command, plus one module shared
with the product's workspace route (decision A4). The steps that matter most
cannot run inside Postgres: Storage files must be deleted through the Storage
API, Polar revocation is an HTTP call, and the auth user is deleted through
the Auth admin API. Every database step is a service-role delete that needs no
new grant, which avoids a migration, a switch, and a production schema deploy
before the command can be used.

### Shared workspace-deletion module

`shared/workspaces/WorkspaceDeletion/WorkspaceDeletion.ts`, extracted from
`supabase/functions/workspaces/[workspaceId].delete.ts` so the command deletes
a workspace exactly as the product does. It runs in Deno and Node, so it uses
`.ts` import specifiers and no runtime-specific APIs.

```ts
export const WorkspaceDeletion = {
  /** Every stored file the workspace's deletion removes, by bucket. */
  listFiles(options: {
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
  }): Promise<WorkspaceFileList[]>;

  /** Deletes a workspace, its subscription, and its stored files. */
  deleteWorkspace(options: {
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
    revokePolarSubscription: (polarSubscriptionId: string) => Promise<void>;
    onCleanupFailure?: (failure: WorkspaceCleanupFailure) => void;
  }): Promise<WorkspaceDeletionResult>;
};
```

- **Cleanup policy:** the Polar revoke and the two Storage purges are cleanup.
  When `onCleanupFailure` is given, a cleanup failure is reported to it and
  the deletion continues, which is what the product route does today. When it
  is omitted, the first cleanup failure throws before the workspace row is
  deleted, which is what the command needs to promise that no file is left.
  The `subscriptions` and `workspaces` deletes always throw on failure.
- **Product route:** keeps its owner check, then calls `deleteWorkspace` with
  `PolarClient.revokeSubscription` and an `onCleanupFailure` that logs the same
  context it logs today.
- **One behavior change to the route:** removals are sent in chunks of at most
  1,000 paths, the Storage API's limit per call. Today a workspace with more
  than 1,000 files fails its purge, the error is logged, and the files are
  orphaned. Listing errors now throw too, where today a failed page is read as
  the end of the listing.

### Command modules

```text
apps/ava-cli/src/UserCli/
  UserCli.ts                        `ava user` group and its help specs
  UserDeleteCli/
    UserDeleteCli.ts                options, help spec, target parsing, admin
                                    client from the loaded env file
    UserFootprint.types.ts          what the reader returns
    UserFootprint.constants.ts      resource and cleared-row kinds, print order
    UserFootprint.fixtures.ts       footprint builders for unit tests
    runUserDelete/                  resolve, read, plan, print, confirm, run
    UserFootprintReader/            reads every fact the plan needs
    UserDeletionPlan/               footprint to deletions and blockers, pure
    UserDeletionText/               plan and summary to printable lines, pure
    UserDeletion/                   builds and runs the deletion steps in order
    createPolarSubscriptionRevoker/ revokes with Polar, tolerating done cases
    createUserDeleteDependencies/   wires reader and deletion to one client
    __tests__/                      the local-stack integration suite
```

`runUserDelete` takes its collaborators (reader, deletion, prompt, terminal
check, output) as arguments, so the gating rules are unit-tested without a
database. `createUserDeleteDependencies` builds them from one Supabase client,
which lets the integration suite fake only Polar and the terminal. `main.ts` adds `.addCommand("user", UserCli)` and passes the user
help specs to `CommandHelp.processArgv` with the Supabase ones.

### Removed

- `scripts/db/delete-user/` and the `db:delete-user` script in
  `package.json`.
- `scripts/utils/loadProductionEnv.ts`, whose only caller is the removed
  script.

## Errors

| Situation | Message |
| --- | --- |
| Unknown email or id | "No user with email `<email>`." or "No user with id `<id>`." Exit 1. |
| Both or neither of `--email` and `--id` | "Pass exactly one of --email and --id." Exit 1. |
| A step fails | The step, Supabase's or Polar's message, the steps already finished, and "Rerun the same command to finish." Exit 1. |
| The auth delete fails | Supabase's message, plus: "Supabase refuses to delete a user who still owns Storage objects, such as a file they uploaded into someone else's workspace. Remove those files, then rerun." Exit 1. |

## Production runbook

A new `docs/user-deletion.md` holds the steps Pablo runs. Agents never run them.

1. **Prerequisites:** `pnpm build:ava-cli` on the commit that ships the
   command. `.env.production` with `VITE_SUPABASE_API_URL` and
   `SUPABASE_SERVICE_ROLE_KEY`. For any user with a Polar-billed
   subscription, `POLAR_ACCESS_TOKEN` (an organization token with the
   `subscriptions:write` scope) and `POLAR_SERVER_TYPE=production`.
2. **Backup, once per sitting:** roles, schema, and data of the `public`,
   `auth`, and `storage` schemas with `supabase db dump --db-url`, to a
   directory outside every repository. The runbook states that Storage file
   contents and Polar state are not in the dump and cannot be restored.
3. **Dry run every id:** a loop over `approved-user-ids.txt` with
   `--dry-run --env production`, printing which ids block.
4. **Delete:** the same loop with `--yes --env production`, each invocation
   reading stdin from `/dev/null` so the loop's file is not consumed.
5. **Restore, only after a mistaken deletion:** load the three dump files
   into a scratch database with Supabase's documented `psql` restore command,
   then copy the user's rows back. The copy-back is a manual SQL step planned
   for the specific user, and the runbook says so plainly.

## Testing

Red/green TDD throughout. No test touches a seeded user: each creates its own
users with unique `@example.com` addresses and removes whatever is left in
`afterEach`.

| Test | Runner | Proves |
| --- | --- | --- |
| `WorkspaceDeletion.test.ts` | root `pnpm test:frontend` | Steps run in the product's order. Removals are chunked at 1,000. Without `onCleanupFailure` a Storage failure throws before the workspace row is deleted. With it, the failure is reported and the row is still deleted. A missing subscription skips the revoke. |
| `UserDeletionPlan.test.ts` | `pnpm test:ava-cli` | Each blocker fires on its condition and only then. A solo owner and a user with no workspace produce no blocker. Missing Polar variables block only when a Polar-billed subscription exists. |
| `UserDeletionText.test.ts` | `pnpm test:ava-cli` | The plan lists every count and blocker. The production warning appears only for `production`. |
| `UserDeletion.test.ts` | `pnpm test:ava-cli` | Steps run in order. The first failure stops the run and reports the finished steps. |
| `createPolarSubscriptionRevoker.test.ts` | `pnpm test:ava-cli` | "Not found" and "already canceled" count as revoked. Any other Polar error throws. |
| `runUserDelete.test.ts` | `pnpm test:ava-cli` | A dry run never prompts or deletes. A blocker exits 1 without deleting. No terminal and no `--yes` exits 1 without deleting. A declined prompt deletes nothing. An unknown user exits 1. |
| `UserDeleteCli.test.ts` | `pnpm test:ava-cli` | Exactly one of `--email` and `--id` is accepted, and `--id` must be a UUID. |
| `userDelete.integration.supabase.test.ts` | new `pnpm --filter @avandar/ava-cli test:supabase`, local stack only | Against the local stack: a user with no workspace, a user who owns a workspace with a dataset, a dashboard, a stored file they uploaded, a snapshot, and analytics events, and a user with a Polar-billed subscription (Polar faked) are each deleted with no row left in any table above and no file left in any bucket. An analytics view bucket that held only the fixture's events no longer counts them. A dry run changes nothing. A shared owned workspace and a resource in someone else's workspace each block and change nothing. |
| `workspace-delete.spec.ts` (existing) | `pnpm test:e2e workspace-delete.spec.ts` | The product's workspace deletion still works after the extraction. |

The integration suite gets its own `vitest.supabase.config.ts` and a setup file
that refuses any non-local `SUPABASE_URL`, following
`packages/node/etl/vitest.supabase.config.ts`. The default ava-cli suite
excludes `*.supabase.test.ts`. The fixture's stored file is uploaded by the
fixture user's own session, so Storage records the user as its owner, and the
auth delete succeeding proves the file was removed first.

## Decisions

| ID | Decision | Recommendation | Status |
| --- | --- | --- | --- |
| A1 | Flag that targets production | `--env production`, the CLI's existing global option. `--prod` is already refused CLI-wide. | Settled |
| A2 | User's data in other people's workspaces, and owned workspaces other people use | Refuse with the reason. Deleting a teammate's dataset can break dashboards built on it, and spam accounts never hit this. Transferring the data instead is backlog work: [AVA-810](https://linear.app/avandar/issue/AVA-810). | Settled |
| A3 | How the spam sweep names users | Add `--id` alongside `--email`, since the sweep exports ids. | Settled |
| A4 | Where the deletion logic lives | In the command plus the shared workspace module. No migration. | Settled |
| - | Confirmation | `TerminalMenu.confirm`, `--yes` to skip, refuse without a terminal. | Settled |
| - | Backup | Documented manual step, once per sitting. | Settled |

## Out of scope

Deciding who is spam. Deleting production users, which Pablo does through the
spam sweep. Batch mode: the sweep loops over ids. Any user interface. M3's
scheduled deletion of unverified accounts. Deleting the Polar customer.
Pre-checking Storage objects the user uploaded outside their own workspaces.
Transferring the user's shared data to someone else instead of refusing,
tracked in [AVA-810](https://linear.app/avandar/issue/AVA-810).

## Risks

- **Bundling shared code into `ava`:** `ava` imports no `$/` module today. A
  probe during planning bundled a shared module that uses `$/` and `.ts`
  specifiers with `apps/ava-cli/tsconfig.build.json`, and tsup's code and
  declaration builds both succeeded. The implementation's build and smoke test
  confirm the real bundle runs.
- **Edge route refactor:** the extraction changes a production route. The
  existing e2e spec and the module's unit test cover it, and the chunking and
  listing changes are the only intended behavior change.
- **Polar in local runs:** `.env.development` points Polar at the sandbox.
  A local subscription row with a fake Polar id gets "not found" from the
  sandbox, which counts as revoked.
