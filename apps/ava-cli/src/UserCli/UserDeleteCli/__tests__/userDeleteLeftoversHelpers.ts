import { USER_ID_COLUMNS } from "@ava-cli/UserCli/UserDeleteCli/__tests__/userDeleteFixtures";
import { prop } from "@avandar/utils";
import type { Client } from "pg";

/** One count of the user's rows, labeled with where it looks. */
type CountQuery = Readonly<{ label: string; sql: string; value: string }>;

async function _countQuery(
  options: Readonly<{ db: Client; query: CountQuery }>,
): Promise<readonly [string, number]> {
  const { db, query } = options;
  const { rows } = await db.query<{ count: string }>(query.sql, [query.value]);
  return [query.label, Number(rows[0]?.count ?? 0)];
}

function _buildCountQueries(
  options: Readonly<{ userId: string; email: string }>,
): CountQuery[] {
  const { userId, email } = options;
  return [
    ...USER_ID_COLUMNS.map(([table, column]) => {
      return {
        label: `${table}.${column}`,
        sql: `select count(*)::text as count from ${table} where ${column} = $1`,
        value: userId,
      };
    }),
    {
      label: "auth.users",
      sql: "select count(*)::text as count from auth.users where id = $1",
      value: userId,
    },
    {
      label: "storage.objects.owner_id",
      sql: "select count(*)::text as count from storage.objects where owner_id = $1",
      value: userId,
    },
    {
      label: "public.resource_shares",
      sql:
        "select count(*)::text as count from public.resource_shares " +
        "where principal_type = 'user' and principal_id = $1",
      value: userId,
    },
    {
      label: "public.workspace_invites.email",
      sql:
        "select count(*)::text as count from public.workspace_invites " +
        "where lower(email) = lower($1)",
      value: email,
    },
  ];
}

/**
 * Every place a row of the user can remain, as `label: count` for each place
 * that is not empty. Empty means the user left nothing behind.
 */
export async function findRowsLeftForUser(
  options: Readonly<{ db: Client; userId: string; email: string }>,
): Promise<string[]> {
  const { db, userId, email } = options;
  const leftoverEntries = await Promise.all(
    _buildCountQueries({ userId, email }).map((query) => {
      return _countQuery({ db, query });
    }),
  );
  return leftoverEntries
    .filter(([, numRows]) => {
      return numRows > 0;
    })
    .map(([label, numRows]) => {
      return `${label}: ${numRows}`;
    });
}

/** Stored files still under the workspaces or the dashboards' snapshots. */
export async function findFilesLeft(
  options: Readonly<{
    db: Client;
    workspaceIds: readonly string[];
    dashboardIds: readonly string[];
  }>,
): Promise<string[]> {
  const { rows } = await options.db.query<{ path: string }>(
    "select bucket_id || '/' || name as path from storage.objects " +
      "where (bucket_id = 'workspaces' and split_part(name, '/', 1) = any ($1::text[])) " +
      "or (bucket_id in ('published', 'published-private') " +
      "and split_part(name, '/', 2) = any ($2::text[]))",
    [options.workspaceIds, options.dashboardIds],
  );
  return rows.map(prop("path"));
}

/** Each `public` column with a foreign key to `auth.users`, as table.column. */
export async function listUserForeignKeyColumns(db: Client): Promise<string[]> {
  const { rows } = await db.query<{ table_column: string }>(
    "select n.nspname || '.' || cl.relname || '.' || a.attname as table_column " +
      "from pg_constraint c " +
      "join pg_class cl on cl.oid = c.conrelid " +
      "join pg_namespace n on n.oid = cl.relnamespace " +
      "join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey) " +
      "where c.contype = 'f' and c.confrelid = 'auth.users'::regclass " +
      "and n.nspname = 'public'",
  );
  return rows.map(prop("table_column"));
}
