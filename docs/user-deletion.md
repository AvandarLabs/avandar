# Deleting a user

How to delete one user and everything that belongs to them with
`ava user delete`, locally or in production.

Design: [the `ava user delete` spec](archive/2026-12-15-ava-user-delete-design.md).

## What it does

The command deletes every workspace the user owns, through the same path the
product uses (subscription, stored files, snapshots, then the workspace and
all its rows), then the user's share grants, invites to their email,
analytics events, and the auth user. Deleting the auth user also removes the
user's profiles, memberships in other workspaces, and personal settings. Rows
the user left in other people's workspaces, such as comments and activity
events, stay there with the user cleared.

It reads everything first and refuses, changing nothing, when deleting would
remove data other people use or when it lacks a credential. Every refusal
prints its fix. It leaves the user's Polar customer record:
`ava polar customer remove --email <email>` removes that.

| Option | Meaning |
| --- | --- |
| `--email <email>` or `--id <user-id>` | The user to delete. Pass exactly one. A user id is a UUID. |
| `--dry-run` | Print what would be deleted and what blocks. Deletes nothing. |
| `--yes`, `-y` | Delete without the confirmation prompt. Required without a terminal. |
| `--env <name>` | Load `.env.<name>`. Without it the command loads `.env.development`, the local stack. |

There is no `--prod` flag. The command refuses it with
`Unknown option --prod.`, as it refuses any flag it does not know, and changes
nothing.

It exits 0 when it deleted the user, when a dry run found nothing blocking,
and when the confirmation prompt was declined. It exits 1 when the user does
not exist, when anything blocks (in a dry run too), when an option is
invalid, when it needs the prompt but has no terminal, and when a step fails.

## Locally

```bash
pnpm build:ava-cli
ava user delete --email someone@example.com --dry-run
ava user delete --email someone@example.com
```

`ava` refuses to run when it does not match the checkout's `apps/ava-cli`,
so build it first.
Without `--yes`, the last command prints the plan and asks "Delete this user
and everything above? This cannot be undone." with No selected.

## In production

Agents never run these steps. Run them yourself, in order, from the
repository root of a checkout that has `ava user delete`.

### 1. Prepare

```bash
pnpm build:ava-cli
```

This builds `ava` from the checkout and points the `ava` on your `PATH` at it.

`.env.production` must hold `VITE_SUPABASE_API_URL` and
`SUPABASE_SERVICE_ROLE_KEY`. A user with a subscription billed through Polar
is refused until `.env.production` also holds `POLAR_ACCESS_TOKEN`, an
organization access token with the `subscriptions:write` scope, and
`POLAR_SERVER_TYPE=production`.

Every `--env production` run prints `Target: production` with the Supabase
API URL, then `WARNING: this deletes data from the PRODUCTION database.`

### 2. Back up, once per sitting

Copy the production connection string from the Supabase dashboard: open the
project and click **Connect**, then copy the session pooler string with the
database password filled in. Percent-encode any special characters in the
password, which `supabase db dump --db-url` requires. The dump needs Docker
running.

```bash
export AVANDAR_PROD_DB_URL='<production connection string>'
export AVANDAR_BACKUP_DIR="$HOME/avandar-backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$AVANDAR_BACKUP_DIR"
pnpm exec supabase db dump --db-url "$AVANDAR_PROD_DB_URL" --role-only -f "$AVANDAR_BACKUP_DIR/roles.sql"
pnpm exec supabase db dump --db-url "$AVANDAR_PROD_DB_URL" -f "$AVANDAR_BACKUP_DIR/schema.sql"
pnpm exec supabase db dump --db-url "$AVANDAR_PROD_DB_URL" \
  --data-only --use-copy --schema public,auth,storage \
  -x storage.buckets_vectors -x storage.vector_indexes \
  -f "$AVANDAR_BACKUP_DIR/data.sql"
ls -lh "$AVANDAR_BACKUP_DIR"
```

Go on only when all three files are listed and none is empty. The data dump
leaves out `storage.buckets_vectors` and `storage.vector_indexes`, as
Supabase's own backup procedure does, because a dump that includes them fails
to load. The backup holds every user's data, including password hashes: keep
it outside every repository.

The dump holds the database rows of the `public`, `auth`, and `storage`
schemas only. It cannot restore deleted Storage files, revoked Polar
subscriptions, or the saved passwords of the user's database connections,
which live in Vault and are deleted with their connection.

### 3. Dry run every approved id

`approved-user-ids.txt` is the spam sweep's export, one user id per line.

```bash
while read -r user_id || [ -n "$user_id" ]; do
  ava user delete --id "$user_id" --env production --dry-run < /dev/null || echo "NOT READY: $user_id"
done < approved-user-ids.txt
```

An id prints `NOT READY` when something blocks it, when it matches no user,
or when the command could not run. The lines above it say which. Resolve or
drop every such id before going on. Check each user's last sign-in date in
the plan too: an account can become active after the sweep's report is
written.

### 4. Delete

```bash
while read -r user_id || [ -n "$user_id" ]; do
  ava user delete --id "$user_id" --env production --yes < /dev/null || echo "FAILED: $user_id"
done < approved-user-ids.txt
```

Each run reads stdin from `/dev/null`, so it cannot consume the id list, and
`--yes` is required because no run has a terminal. The command checks for
blockers again before deleting: a blocked id is refused and nothing of it is
deleted. Rerun any failed id on its own. Every step is safe to repeat, so a
rerun finishes a partial deletion.

### 5. Restore after a mistaken deletion

This restores the backup into a scratch project, never into production. It
needs `psql`.

1. Create a new, empty Supabase project in the dashboard. Enable every
   non-default extension production has (**Database**, then **Extensions**),
   and Database Webhooks if production uses them. Copy the new project's
   connection string from its **Connect** dialog.
2. Load the backup into it, with `AVANDAR_BACKUP_DIR` set to the backup's
   directory:

   ```bash
   psql \
     --single-transaction \
     --variable ON_ERROR_STOP=1 \
     --file "$AVANDAR_BACKUP_DIR/roles.sql" \
     --file "$AVANDAR_BACKUP_DIR/schema.sql" \
     --command 'SET session_replication_role = replica' \
     --file "$AVANDAR_BACKUP_DIR/data.sql" \
     --dbname '<scratch connection string>'
   ```

3. Copying the user's rows from the scratch copy back into production is a
   manual SQL operation planned for that user. Plan it from the scratch copy
   before touching production, and delete the scratch project afterwards.
