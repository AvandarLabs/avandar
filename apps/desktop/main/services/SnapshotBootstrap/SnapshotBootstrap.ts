import { clearDraftsOfAnotherAccount } from "./SnapshotBootstrapDraftOwner";
import { SnapshotBootstrapLocationMirror } from "./SnapshotBootstrapLocationMirror";
import { SnapshotBootstrapSqliteHelpers } from "./SnapshotBootstrapSqliteHelpers";
import type { SupabaseRestClient } from "../createSupabaseRestClient/createSupabaseRestClient";
import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";

const LOCATION_MIRROR_TABLE_SET: ReadonlySet<string> = new Set(
  SnapshotBootstrapLocationMirror.LOCATION_MIRROR_TABLES,
);
const DRAFTS_TABLE = "data_pages__drafts";

type Logger = {
  log: (msg: string) => void;
  error: (msg: string) => void;
};

const NOOP_LOGGER: Logger = {
  log: () => {},
  error: () => {},
};

/**
 * Inputs for `SnapshotBootstrap.bootstrapSnapshotIfNeeded`, providing the
 * local SQLite database, Supabase REST reader, user token, optional explicit
 * account identifier, optional commit-validity guard, and table names to
 * mirror.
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

function _partitionBootstrapTables(
  options: Readonly<{
    tables: readonly string[];
    liveTables: ReadonlySet<string>;
    accountId: string | undefined;
    logger: Logger;
  }>,
): { liveNonLocationTables: string[]; liveLocationTables: string[] } {
  const { tables, liveTables, accountId, logger } = options;
  const liveNonLocationTables: string[] = [];
  const liveLocationTables: string[] = [];
  const seenLocationTables = new Set<string>();

  tables.forEach((table) => {
    if (!liveTables.has(table)) {
      logger.log(`[snapshot-bootstrap] skip ${table}: not in local schema`);
      return;
    }
    if (table === DRAFTS_TABLE && accountId === undefined) {
      logger.log(`[snapshot-bootstrap] skip ${table}: account is unknown`);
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

function _commitFetchedNonLocationRows(
  options: Readonly<{
    context: Readonly<BootstrapRunContext>;
    table: string;
    rows: ReadonlyArray<Record<string, unknown>>;
  }>,
): "continue" | "stale" {
  const { db, shouldCommit, logger } = options.context;
  const { table, rows } = options;
  const tx = db.transaction(() => {
    if (!shouldCommit()) {
      return false;
    }
    SnapshotBootstrapSqliteHelpers.insertRowsInActiveTransaction({
      db,
      table,
      rows,
    });
    return true;
  });
  const committed =
    SnapshotBootstrapSqliteHelpers.runWithSqliteForeignKeysSuspended({
      db,
      task: tx,
    });
  if (!committed) {
    return "stale";
  }
  logger.log(`[snapshot-bootstrap] ${table}: inserted ${rows.length} rows`);
  return "continue";
}

async function _bootstrapOneNonLocationTable(
  options: Readonly<{
    context: Readonly<BootstrapRunContext>;
    table: string;
  }>,
): Promise<"continue" | "stale" | undefined> {
  const { db, rest, accessToken, shouldCommit, logger } = options.context;
  const { table } = options;
  if (!shouldCommit()) {
    return "stale";
  }
  const existing = SnapshotBootstrapSqliteHelpers.readSqliteRowCount({
    db,
    table,
  });
  if (existing > 0) {
    logger.log(
      `[snapshot-bootstrap] skip ${table}: already has ${existing} rows`,
    );
    return "continue";
  }

  logger.log(`[snapshot-bootstrap] fetching ${table}`);
  const rows = await rest.selectAll({ table, accessToken });
  if (rows.length === 0) {
    logger.log(`[snapshot-bootstrap] ${table}: 0 rows`);
    return "continue";
  }

  return _commitFetchedNonLocationRows({
    context: options.context,
    table,
    rows,
  });
}

async function _bootstrapNonLocationTables(
  options: Readonly<{
    context: Readonly<BootstrapRunContext>;
    tables: readonly string[];
  }>,
): Promise<{ error: unknown } | undefined> {
  try {
    // Sequential `for...of` because each iteration awaits a Supabase request
    // and keeps per-table bootstrap ordering deterministic.
    for (const table of options.tables) {
      const outcome = await _bootstrapOneNonLocationTable({
        context: options.context,
        table,
      });
      if (outcome === "stale") {
        return undefined;
      }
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
    const rows = await rest.selectAll({ table, accessToken });
    fetchedEntries.push({ table, rows });
  }

  const committed = SnapshotBootstrapLocationMirror.replaceLocationMirrorTables(
    {
      db,
      entries: fetchedEntries,
      accountId: options.accountId,
      shouldCommit,
    },
  );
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

function _clearPreviousAccountData(
  options: Readonly<{
    context: BootstrapRunContext;
    liveNonLocationTables: readonly string[];
    liveLocationTables: readonly string[];
    effectiveAccountId: string | undefined;
  }>,
): void {
  const {
    context,
    liveNonLocationTables,
    liveLocationTables,
    effectiveAccountId,
  } = options;
  if (liveNonLocationTables.includes(DRAFTS_TABLE) && context.shouldCommit()) {
    clearDraftsOfAnotherAccount({
      db: context.db,
      accountId: effectiveAccountId,
    });
  }
  if (liveLocationTables.length > 0 && context.shouldCommit()) {
    SnapshotBootstrapLocationMirror.clearLocationMirrorIfAccountChanged({
      db: context.db,
      accountId: effectiveAccountId,
    });
  }
}

async function _bootstrapSnapshotIfNeeded(
  args: Readonly<BootstrapSnapshotArgs>,
): Promise<void> {
  const context = _buildBootstrapRunContext(args);
  if (!context.shouldCommit()) {
    return;
  }
  const effectiveAccountId =
    SnapshotBootstrapLocationMirror.normalizeAccountId(args.accountId) ??
    SnapshotBootstrapLocationMirror.extractAccountIdFromJwt(args.accessToken);
  const { liveNonLocationTables, liveLocationTables } =
    _partitionBootstrapTables({
      tables: args.tables,
      liveTables: SnapshotBootstrapSqliteHelpers.listLocalSqliteTables(
        context.db,
      ),
      accountId: effectiveAccountId,
      logger: context.logger,
    });

  context.logger.log("[snapshot-bootstrap] starting");
  try {
    _clearPreviousAccountData({
      context,
      liveNonLocationTables,
      liveLocationTables,
      effectiveAccountId,
    });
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

/**
 * Desktop snapshot bootstrap and location-mirror isolation helpers used by
 * auth hooks after sign-in, session refresh, account switch, and sign-out.
 */
export const SnapshotBootstrap = {
  /**
   * Location mirror tables that require per-account isolation and atomic
   * full replacement whenever an authenticated desktop session refreshes.
   */
  LOCATION_MIRROR_TABLES:
    SnapshotBootstrapLocationMirror.LOCATION_MIRROR_TABLES,

  /**
   * Atomically deletes every row from any live location mirror table and
   * clears the local location-mirror owner record without touching other
   * tables.
   *
   * Called on sign-out and on account switches so cached location rows never
   * survive a sign-out or leak across accounts.
   */
  clearLocationMirrorTables:
    SnapshotBootstrapLocationMirror.clearLocationMirrorTables,

  /**
   * Clears the local location mirror tables whenever `accountId` cannot be
   * positively matched to the stored account owner, including missing or
   * blank account IDs, unowned legacy rows, or a different stored owner.
   *
   * Called before authenticated snapshot refreshes so a failed fetch can
   * never expose legacy or another account's cached location rows.
   */
  clearLocationMirrorIfAccountChanged:
    SnapshotBootstrapLocationMirror.clearLocationMirrorIfAccountChanged,

  /**
   * Pulls syncable tables from Supabase REST into local SQLite: fills empty
   * non-location tables once, and atomically refreshes live location mirror
   * tables with per-account isolation. Drafts are scoped to the resolved
   * account before any fetch and are skipped when no account is known.
   *
   * Called by desktop auth hooks after sign-in or online session refresh and
   * by dev-token startup bootstrap.
   */
  bootstrapSnapshotIfNeeded: _bootstrapSnapshotIfNeeded,
};
