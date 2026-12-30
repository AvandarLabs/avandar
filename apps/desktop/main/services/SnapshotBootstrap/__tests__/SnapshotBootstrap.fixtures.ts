/*
 * Shared test doubles and location-mirror SQLite fixtures for SnapshotBootstrap
 * integration suites.
 */
import { mock } from "bun:test";
import { join } from "node:path";
import { openSqliteDatabase, runMigrations } from "../../SqliteService/Sqlite";
import { SnapshotBootstrap } from "../SnapshotBootstrap";
import type { SupabaseRestClient } from "../../createSupabaseRestClient/createSupabaseRestClient";
import type { AvaSqliteDatabase } from "../../SqliteService/Sqlite";

/** Sample row shape for `datasets__geocoding_bindings` integration tests. */
export type LocationBindingRow = {
  id: string;
  dataset_id: string;
  country_code: string;
};

/** Sample row shape for `datasets__geocoded_addresses` integration tests. */
export type LocationAddressRow = {
  id: string;
  dataset_id: string;
  address_key: string;
  address_text: string;
  latitude: number | null;
  longitude: number | null;
};

const LOCATION_MIRROR_SCHEMA_MIGRATION = {
  name: "001_location_mirror.sql",
  sql: `
    create table datasets (
      id text primary key not null,
      name text not null
    );
    create table datasets__geocoding_bindings (
      id text primary key not null,
      dataset_id text not null,
      country_code text not null
    );
    create table datasets__geocoded_addresses (
      id text primary key not null,
      dataset_id text not null,
      address_key text not null,
      address_text text not null,
      latitude real,
      longitude real
    );
  `,
} as const;

/** Builds a synthetic dataset row for location-mirror integration tests. */
export function makeSampleDatasetA(): { id: string; name: string } {
  return { id: "ds-1", name: "Example Sites" };
}

/** Builds a synthetic binding row for the first location-mirror account. */
export function makeSampleBindingA(): LocationBindingRow {
  return { id: "bind-1", dataset_id: "ds-1", country_code: "GB" };
}

/** Builds a synthetic found-location row for the first account. */
export function makeSampleAddressA(): LocationAddressRow {
  return {
    id: "addr-1",
    dataset_id: "ds-1",
    address_key: "221b baker street",
    address_text: "221B Baker Street",
    latitude: 51.5237,
    longitude: -0.1585,
  };
}

/** Builds a synthetic binding row for replacement refresh tests. */
export function makeSampleBindingB(): LocationBindingRow {
  return { id: "bind-2", dataset_id: "ds-2", country_code: "US" };
}

/** Builds a synthetic found-location row for replacement refresh tests. */
export function makeSampleAddressB(): LocationAddressRow {
  return {
    id: "addr-2",
    dataset_id: "ds-2",
    address_key: "10 example lane",
    address_text: "10 Example Lane",
    latitude: 40.7128,
    longitude: -74.006,
  };
}

/**
 * A `SupabaseRestClient` that answers from a fixed table-to-rows map, plus the
 * list of tables it was actually asked for. A table missing from the map
 * answers with no rows, which is how the suite says "live, but empty".
 */
export function makeRest(
  responsesByTable: Record<string, ReadonlyArray<Record<string, unknown>>>,
): { rest: SupabaseRestClient; calls: string[] } {
  const calls: string[] = [];
  const rest: SupabaseRestClient = {
    selectAll: mock(async (options: { table: string; accessToken: string }) => {
      calls.push(options.table);
      return responsesByTable[options.table] ?? [];
    }),
  };
  return { rest, calls };
}

/**
 * Builds a `SupabaseRestClient` that returns fixture rows for other tables and
 * rejects when asked for `failOnTable`, for testing error and isolation paths.
 */
export function makeFailingRest(
  options: Readonly<{
    responsesByTable?: Record<string, ReadonlyArray<Record<string, unknown>>>;
    failOnTable: string;
    errorMessage?: string;
  }>,
): { rest: SupabaseRestClient; calls: string[] } {
  const calls: string[] = [];
  const rest: SupabaseRestClient = {
    selectAll: mock(
      async (selectOptions: { table: string; accessToken: string }) => {
        calls.push(selectOptions.table);
        if (selectOptions.table === options.failOnTable) {
          throw new Error(
            options.errorMessage ?? `fetch failed for ${selectOptions.table}`,
          );
        }
        return options.responsesByTable?.[selectOptions.table] ?? [];
      },
    ),
  };
  return { rest, calls };
}

/**
 * Builds an unsigned synthetic 3-part base64url JWT carrying `sub` for
 * SnapshotBootstrap account-id extraction tests.
 */
export function makeSyntheticJwtWithSub(sub: string): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ sub, aud: "authenticated", role: "authenticated" }),
  ).toString("base64url");
  return `${header}.${payload}.synthetic-sig`;
}

/**
 * Opens a temporary SQLite test database containing `datasets` and both
 * location mirror tables for SnapshotBootstrap integration tests.
 */
export function openLocationMirrorTestDb(dir: string): AvaSqliteDatabase {
  const db = openSqliteDatabase(join(dir, "location-mirror.sqlite"));
  runMigrations(db, [LOCATION_MIRROR_SCHEMA_MIGRATION]);
  return db;
}

/** Reads all rows from `datasets__geocoding_bindings` ordered by `id`. */
export function readLocationBindings(
  db: AvaSqliteDatabase,
): LocationBindingRow[] {
  return db
    .query<LocationBindingRow, []>(
      "select id, dataset_id, country_code from datasets__geocoding_bindings order by id",
    )
    .all();
}

/** Reads all rows from `datasets__geocoded_addresses` ordered by `id`. */
export function readLocationAddresses(
  db: AvaSqliteDatabase,
): LocationAddressRow[] {
  return db
    .query<LocationAddressRow, []>(
      "select id, dataset_id, address_key, address_text, latitude, longitude from datasets__geocoded_addresses order by id",
    )
    .all();
}

/** Reads all rows from `datasets` ordered by `id`. */
export function readDatasetRows(
  db: AvaSqliteDatabase,
): Array<{ id: string; name: string }> {
  return db
    .query<{ id: string; name: string }, []>(
      "select id, name from datasets order by id",
    )
    .all();
}

/** Creates a manually resolvable promise for deterministic async tests. */
export function makeDeferred(): {
  promise: Promise<void>;
  resolve: () => void;
} {
  let resolveDeferred: () => void = () => {};
  const promise = new Promise<void>((resolve) => {
    resolveDeferred = resolve;
  });
  return { promise, resolve: resolveDeferred };
}

/** Reads all rows from `_location_mirror_owner`. */
export function readLocationOwnerRows(
  db: AvaSqliteDatabase,
): Array<{ account_id: string }> {
  return db
    .query<{ account_id: string }, []>(
      "select account_id from _location_mirror_owner",
    )
    .all();
}

/** Reads the current SQLite `PRAGMA foreign_keys` integer value. */
export function readForeignKeysPragma(
  db: AvaSqliteDatabase,
): number | undefined {
  return db.query<{ foreign_keys: number }, []>("pragma foreign_keys;").get()
    ?.foreign_keys;
}

/**
 * Seeds account A's fixture rows through `bootstrapSnapshotIfNeeded` so tests
 * start from an authenticated, owner-tracked local mirror state.
 */
export async function seedLocationMirrorAccountA(
  options: Readonly<{
    db: AvaSqliteDatabase;
    includeDatasets?: boolean;
    accessToken?: string;
    accountId?: string;
  }>,
): Promise<void> {
  const { rest } = makeRest({
    datasets: [makeSampleDatasetA()],
    datasets__geocoding_bindings: [makeSampleBindingA()],
    datasets__geocoded_addresses: [makeSampleAddressA()],
  });
  const tables = options.includeDatasets
    ? ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES]
    : [...SnapshotBootstrap.LOCATION_MIRROR_TABLES];
  await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
    db: options.db,
    rest,
    accessToken: options.accessToken ?? "token-a",
    accountId: options.accountId,
    tables,
  });
}
