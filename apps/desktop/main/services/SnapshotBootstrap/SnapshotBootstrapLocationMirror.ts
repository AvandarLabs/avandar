import { SnapshotBootstrapSqliteHelpers } from "./SnapshotBootstrapSqliteHelpers";
import type { AvaSqliteDatabase } from "../SqliteService/Sqlite";

const LOCATION_MIRROR_TABLES = [
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
] as const;

const LOCATION_MIRROR_OWNER_TABLE = "_location_mirror_owner";
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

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
  if (
    !SnapshotBootstrapSqliteHelpers.listLocalSqliteTables(db).has(
      LOCATION_MIRROR_OWNER_TABLE,
    )
  ) {
    return undefined;
  }
  const row = db
    .query<{ account_id: string }, []>(
      `select account_id from ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(LOCATION_MIRROR_OWNER_TABLE)} where singleton = 1`,
    )
    .get();
  return _normalizeAccountId(row?.account_id);
}

function _replaceOneLocationMirrorTable(
  options: Readonly<{
    db: AvaSqliteDatabase;
    table: string;
    rows: ReadonlyArray<Record<string, unknown>>;
  }>,
): void {
  const { db, table, rows } = options;
  db.run(
    `delete from ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(table)};`,
  );
  SnapshotBootstrapSqliteHelpers.insertRowsInActiveTransaction({
    db,
    table,
    rows,
  });
}

function _writeLocationMirrorOwner(
  options: Readonly<{ db: AvaSqliteDatabase; accountId: string }>,
): void {
  const { db, accountId } = options;
  db.run(`
    create table if not exists ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(LOCATION_MIRROR_OWNER_TABLE)} (
      singleton integer primary key check (singleton = 1),
      account_id text not null
    );
  `);
  db.run(
    `insert or replace into ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(LOCATION_MIRROR_OWNER_TABLE)} (singleton, account_id) values (1, ?);`,
    [accountId],
  );
}

function _clearLocationMirrorOwner(db: AvaSqliteDatabase): void {
  if (
    SnapshotBootstrapSqliteHelpers.listLocalSqliteTables(db).has(
      LOCATION_MIRROR_OWNER_TABLE,
    )
  ) {
    db.run(
      `delete from ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(LOCATION_MIRROR_OWNER_TABLE)};`,
    );
  }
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
      _replaceOneLocationMirrorTable({ db, table, rows });
    });
    if (accountId !== undefined) {
      _writeLocationMirrorOwner({ db, accountId });
    } else {
      _clearLocationMirrorOwner(db);
    }
    return true;
  });
  return SnapshotBootstrapSqliteHelpers.runWithSqliteForeignKeysSuspended({
    db,
    task: tx,
  });
}

function _clearLocationMirrorTables(db: AvaSqliteDatabase): void {
  const tx = db.transaction(() => {
    const liveTables = SnapshotBootstrapSqliteHelpers.listLocalSqliteTables(db);
    LOCATION_MIRROR_TABLES.forEach((table) => {
      if (liveTables.has(table)) {
        db.run(
          `delete from ${SnapshotBootstrapSqliteHelpers.makeQuotedSqliteIdentFromName(table)};`,
        );
      }
    });
    _clearLocationMirrorOwner(db);
  });
  SnapshotBootstrapSqliteHelpers.runWithSqliteForeignKeysSuspended({
    db,
    task: tx,
  });
}

function _clearLocationMirrorIfAccountChanged(
  options: Readonly<{ db: AvaSqliteDatabase; accountId: string | undefined }>,
): void {
  const normalizedAccountId = _normalizeAccountId(options.accountId);
  const storedOwner = _readLocationMirrorOwnerAccountId(options.db);
  if (
    normalizedAccountId === undefined ||
    storedOwner !== normalizedAccountId
  ) {
    _clearLocationMirrorTables(options.db);
  }
}

/**
 * Location-mirror isolation helpers used by `SnapshotBootstrap` to keep
 * cached found-location rows scoped to one desktop account.
 */
export const SnapshotBootstrapLocationMirror = {
  /**
   * Location mirror tables that require per-account isolation and atomic
   * full replacement whenever an authenticated desktop session refreshes.
   */
  LOCATION_MIRROR_TABLES,

  /**
   * Trims a candidate account id and treats a blank value as missing.
   *
   * Called by `SnapshotBootstrap` when resolving the account for a snapshot
   * refresh.
   */
  normalizeAccountId: _normalizeAccountId,

  /**
   * Reads the JWT `sub` claim as a normalized account id when the token is a
   * three-part base64url JWT.
   *
   * Called by `SnapshotBootstrap` when the caller did not pass an account id.
   */
  extractAccountIdFromJwt: _extractAccountIdFromJwt,

  /**
   * Replaces every fetched location-mirror table and writes or clears the
   * local owner record inside one SQLite transaction.
   *
   * Called by `SnapshotBootstrap` after every location table fetch succeeds.
   */
  replaceLocationMirrorTables: _replaceLocationMirrorTables,

  /**
   * Atomically deletes every row from any live location mirror table and
   * clears the local location-mirror owner record without touching other
   * tables.
   *
   * Called on sign-out and on account switches so cached location rows never
   * survive a sign-out or leak across accounts.
   */
  clearLocationMirrorTables: _clearLocationMirrorTables,

  /**
   * Clears the local location mirror tables whenever `accountId` cannot be
   * positively matched to the stored account owner, including missing or
   * blank account IDs, unowned legacy rows, or a different stored owner.
   *
   * Called before authenticated snapshot refreshes so a failed fetch can
   * never expose legacy or another account's cached location rows.
   */
  clearLocationMirrorIfAccountChanged: _clearLocationMirrorIfAccountChanged,
};
