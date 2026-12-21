import {
  insertRowsInActiveTransaction,
  listLocalSqliteTables,
  quoteSqliteIdent,
  readSqliteRowCount,
  runWithSqliteForeignKeysSuspended,
} from "./SnapshotBootstrapSqliteHelpers";
import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";
import type { SupabaseRestClient } from "../SupabaseRest/SupabaseRest";

/**
 * Location mirror tables that require per-account isolation and atomic full
 * replacement whenever an authenticated desktop session refreshes.
 */
export const LOCATION_MIRROR_TABLES = [
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
] as const;

const LOCATION_MIRROR_TABLE_SET: ReadonlySet<string> = new Set(
  LOCATION_MIRROR_TABLES,
);
const LOCATION_MIRROR_OWNER_TABLE = "_location_mirror_owner";
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

type Logger = {
  log: (msg: string) => void;
  error: (msg: string) => void;
};

const NOOP_LOGGER: Logger = {
  log: () => {},
  error: () => {},
};

/**
 * Inputs for `bootstrapSnapshotIfNeeded`, providing the local SQLite database,
 * Supabase REST reader, user token, optional explicit account identifier,
 * optional commit-validity guard, and table names to mirror.
 */
export type BootstrapSnapshotArgs = {
  db: AvaSqliteDatabase;
  rest: SupabaseRestClient;
  accessToken: string;
  accountId?: string;
  tables: readonly string[];
  shouldCommit?: () => boolean;
  logger?: Logger;
};

type BootstrapRunContext = {
  db: AvaSqliteDatabase;
  rest: SupabaseRestClient;
  accessToken: string;
  shouldCommit: () => boolean;
  logger: Logger;
};

function _normalizeAccountId(
  accountId: string | undefined,
): string | undefined {
  if (accountId === undefined) {
    return undefined;
  }
  const trimmed = accountId.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function _extractAccountIdFromJwt(accessToken: string): string | undefined {
  const parts = accessToken.split(".");
  if (parts.length !== 3) {
    return undefined;
  }
  const [header, payload, signature] = parts;
  if (
    !header ||
    !payload ||
    !signature ||
    !BASE64URL_PATTERN.test(payload) ||
    payload.length % 4 === 1
  ) {
    return undefined;
  }
  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(decoded);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      !("sub" in parsed)
    ) {
      return undefined;
    }
    return typeof parsed.sub === "string"
      ? _normalizeAccountId(parsed.sub)
      : undefined;
  } catch {
    return undefined;
  }
}

function _readLocationMirrorOwnerAccountId(
  db: AvaSqliteDatabase,
): string | undefined {
  if (!listLocalSqliteTables(db).has(LOCATION_MIRROR_OWNER_TABLE)) {
    return undefined;
  }
  const row = db
    .query<{ account_id: string }, []>(
      `select account_id from ${quoteSqliteIdent(LOCATION_MIRROR_OWNER_TABLE)} where singleton = 1`,
    )
    .get();
  return _normalizeAccountId(row?.account_id);
}

function _partitionBootstrapTables(
  options: Readonly<{
    tables: readonly string[];
    liveTables: ReadonlySet<string>;
    logger: Logger;
  }>,
): { liveNonLocationTables: string[]; liveLocationTables: string[] } {
  const { tables, liveTables, logger } = options;
  const liveNonLocationTables: string[] = [];
  const liveLocationTables: string[] = [];
  const seenLocationTables = new Set<string>();

  tables.forEach((table) => {
    if (!liveTables.has(table)) {
      logger.log(`[snapshot-bootstrap] skip ${table}: not in local schema`);
      return;
    }
    if (LOCATION_MIRROR_TABLE_SET.has(table)) {
      if (!seenLocationTables.has(table)) {
        seenLocationTables.add(table);
        liveLocationTables.push(table);
      }
      return;
    }
    liveNonLocationTables.push(table);
  });

  return { liveNonLocationTables, liveLocationTables };
}

function _replaceLocationMirrorTables(
  options: Readonly<{
    db: AvaSqliteDatabase;
    entries: ReadonlyArray<
      Readonly<{
        table: string;
        rows: ReadonlyArray<Record<string, unknown>>;
      }>
    >;
    accountId: string | undefined;
    shouldCommit: () => boolean;
  }>,
): boolean {
  const { db, entries, accountId, shouldCommit } = options;
  const tx = db.transaction(() => {
    if (!shouldCommit()) {
      return false;
    }
    entries.forEach(({ table, rows }) => {
      db.run(`delete from ${quoteSqliteIdent(table)};`);
      insertRowsInActiveTransaction({ db, table, rows });
    });
    if (accountId !== undefined) {
      db.run(`
        create table if not exists ${quoteSqliteIdent(LOCATION_MIRROR_OWNER_TABLE)} (
          singleton integer primary key check (singleton = 1),
          account_id text not null
        );
      `);
      db.run(
        `insert or replace into ${quoteSqliteIdent(LOCATION_MIRROR_OWNER_TABLE)} (singleton, account_id) values (1, ?);`,
        [accountId],
      );
    } else if (listLocalSqliteTables(db).has(LOCATION_MIRROR_OWNER_TABLE)) {
      db.run(`delete from ${quoteSqliteIdent(LOCATION_MIRROR_OWNER_TABLE)};`);
    }
    return true;
  });
  return runWithSqliteForeignKeysSuspended({ db, task: tx });
}

async function _bootstrapNonLocationTables(
  options: Readonly<{
    context: Readonly<BootstrapRunContext>;
    tables: readonly string[];
  }>,
): Promise<{ error: unknown } | undefined> {
  const { db, rest, accessToken, shouldCommit, logger } = options.context;

  try {
    // Sequential `for...of` because each iteration awaits a Supabase request
    // and keeps per-table bootstrap ordering deterministic.
    for (const table of options.tables) {
      if (!shouldCommit()) {
        return undefined;
      }
      const existing = readSqliteRowCount({ db, table });
      if (existing > 0) {
        logger.log(
          `[snapshot-bootstrap] skip ${table}: already has ${existing} rows`,
        );
        continue;
      }

      logger.log(`[snapshot-bootstrap] fetching ${table}`);
      const rows = await rest.selectAll(table, accessToken);
      if (rows.length === 0) {
        logger.log(`[snapshot-bootstrap] ${table}: 0 rows`);
        continue;
      }

      const tx = db.transaction(() => {
        if (!shouldCommit()) {
          return false;
        }
        insertRowsInActiveTransaction({ db, table, rows });
        return true;
      });
      const committed = runWithSqliteForeignKeysSuspended({ db, task: tx });
      if (!committed) {
        return undefined;
      }
      logger.log(`[snapshot-bootstrap] ${table}: inserted ${rows.length} rows`);
    }
    return undefined;
  } catch (error) {
    return { error };
  }
}

async function _refreshLocationMirrorTables(
  options: Readonly<{
    context: Readonly<BootstrapRunContext>;
    tables: readonly string[];
    accountId: string | undefined;
  }>,
): Promise<void> {
  const { db, rest, accessToken, shouldCommit, logger } = options.context;
  const fetchedEntries: Array<{
    table: string;
    rows: ReadonlyArray<Record<string, unknown>>;
  }> = [];

  // Sequential `for...of` because each iteration awaits a Supabase request and
  // all location tables must succeed before the atomic replacement commits.
  for (const table of options.tables) {
    if (!shouldCommit()) {
      return;
    }
    logger.log(`[snapshot-bootstrap] fetching ${table}`);
    const rows = await rest.selectAll(table, accessToken);
    fetchedEntries.push({ table, rows });
  }

  const committed = _replaceLocationMirrorTables({
    db,
    entries: fetchedEntries,
    accountId: options.accountId,
    shouldCommit,
  });
  if (!committed) {
    logger.log("[snapshot-bootstrap] skipped stale location mirror commit");
    return;
  }
  fetchedEntries.forEach(({ table, rows }) => {
    logger.log(
      `[snapshot-bootstrap] ${table}: replaced with ${rows.length} rows`,
    );
  });
}

/**
 * Atomically deletes every row from any live location mirror table and clears
 * the local location-mirror owner record without touching other tables.
 *
 * Called on sign-out and on account switches so cached location rows never
 * survive a sign-out or leak across accounts.
 */
export function clearLocationMirrorTables(db: AvaSqliteDatabase): void {
  const tx = db.transaction(() => {
    const liveTables = listLocalSqliteTables(db);
    LOCATION_MIRROR_TABLES.forEach((table) => {
      if (liveTables.has(table)) {
        db.run(`delete from ${quoteSqliteIdent(table)};`);
      }
    });
    if (liveTables.has(LOCATION_MIRROR_OWNER_TABLE)) {
      db.run(`delete from ${quoteSqliteIdent(LOCATION_MIRROR_OWNER_TABLE)};`);
    }
  });
  runWithSqliteForeignKeysSuspended({ db, task: tx });
}

/**
 * Clears the local location mirror tables whenever `accountId` cannot be
 * positively matched to the stored account owner, including missing or blank
 * account IDs, unowned legacy rows, or a different stored owner.
 *
 * Called before authenticated snapshot refreshes so a failed fetch can never
 * expose legacy or another account's cached location rows.
 */
export function clearLocationMirrorIfAccountChanged(
  options: Readonly<{ db: AvaSqliteDatabase; accountId: string | undefined }>,
): void {
  const normalizedAccountId = _normalizeAccountId(options.accountId);
  const storedOwner = _readLocationMirrorOwnerAccountId(options.db);
  if (
    normalizedAccountId === undefined ||
    storedOwner !== normalizedAccountId
  ) {
    clearLocationMirrorTables(options.db);
  }
}

function _buildBootstrapRunContext(
  args: Readonly<BootstrapSnapshotArgs>,
): BootstrapRunContext {
  return {
    db: args.db,
    rest: args.rest,
    accessToken: args.accessToken,
    shouldCommit:
      args.shouldCommit ??
      (() => {
        return true;
      }),
    logger: args.logger ?? NOOP_LOGGER,
  };
}

/**
 * Pulls syncable tables from Supabase REST into local SQLite: fills empty
 * non-location tables once, and atomically refreshes live location mirror
 * tables with per-account isolation.
 *
 * Called by desktop auth hooks after sign-in or online session refresh and by
 * dev-token startup bootstrap.
 */
export async function bootstrapSnapshotIfNeeded(
  args: Readonly<BootstrapSnapshotArgs>,
): Promise<void> {
  const context = _buildBootstrapRunContext(args);
  if (!context.shouldCommit()) {
    return;
  }
  const effectiveAccountId =
    _normalizeAccountId(args.accountId) ??
    _extractAccountIdFromJwt(args.accessToken);
  const { liveNonLocationTables, liveLocationTables } =
    _partitionBootstrapTables({
      tables: args.tables,
      liveTables: listLocalSqliteTables(context.db),
      logger: context.logger,
    });

  context.logger.log("[snapshot-bootstrap] starting");
  try {
    if (liveLocationTables.length > 0 && context.shouldCommit()) {
      clearLocationMirrorIfAccountChanged({
        db: context.db,
        accountId: effectiveAccountId,
      });
    }
    const nonLocationFailure = await _bootstrapNonLocationTables({
      context,
      tables: liveNonLocationTables,
    });
    if (liveLocationTables.length > 0 && context.shouldCommit()) {
      await _refreshLocationMirrorTables({
        context,
        tables: liveLocationTables,
        accountId: effectiveAccountId,
      });
    }
    if (nonLocationFailure !== undefined) {
      throw nonLocationFailure.error;
    }
  } finally {
    context.logger.log("[snapshot-bootstrap] done");
  }
}
