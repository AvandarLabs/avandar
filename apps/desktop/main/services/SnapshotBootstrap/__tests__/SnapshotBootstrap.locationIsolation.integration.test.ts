/*
 * Integration tests for sign-out cleanup, cross-account clearing, JWT sub
 * owner fallback, and fail-closed legacy-row clearing in SnapshotBootstrap.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openSqliteDatabase, runMigrations } from "../../SqliteService/Sqlite";
import { SnapshotBootstrap } from "../SnapshotBootstrap";
import {
  makeDeferred,
  makeFailingRest,
  makeSampleAddressA,
  makeSampleBindingA,
  makeSampleDatasetA,
  makeSyntheticJwtWithSub,
  openLocationMirrorTestDb,
  readDatasetRows,
  readForeignKeysPragma,
  readLocationAddresses,
  readLocationBindings,
  readLocationOwnerRows,
  seedLocationMirrorAccountA,
} from "./SnapshotBootstrap.fixtures";

describe("bootstrapSnapshotIfNeeded location mirror account isolation", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ava-loc-iso-test-"));
  });

  afterEach(() => {
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
      dir = "";
    }
  });

  it("clearLocationMirrorTables empties both location tables and leaves datasets rows", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({
        db,
        includeDatasets: true,
        accountId: "account-a",
      });

      SnapshotBootstrap.clearLocationMirrorTables(db);

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
      expect(readDatasetRows(db)).toEqual([makeSampleDatasetA()]);
      expect(readLocationOwnerRows(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("clears the prior account location rows before failing when a different account refreshes offline", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({
        db,
        includeDatasets: true,
        accountId: "account-a",
      });

      const failedSwitch = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "offline",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: failedSwitch.rest,
          accessToken: "token-b",
          accountId: "account-b",
          tables: ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("offline");

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
      expect(readDatasetRows(db)).toEqual([makeSampleDatasetA()]);
    } finally {
      db.close();
    }
  });

  it("clears prior account location rows even when a non-location table fetch fails first", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const failedEarly = makeFailingRest({
        failOnTable: "datasets",
        errorMessage: "datasets fetch failed",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: failedEarly.rest,
          accessToken: "token-b",
          accountId: "account-b",
          tables: ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("datasets fetch failed");

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("derives the account owner from a JWT accessToken sub when accountId is omitted", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      const jwtA = makeSyntheticJwtWithSub("account-a");
      const jwtB = makeSyntheticJwtWithSub("account-b");
      await seedLocationMirrorAccountA({ db, accessToken: jwtA });

      const sameAccountFail = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "temporary outage",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: sameAccountFail.rest,
          accessToken: jwtA,
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("temporary outage");
      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);

      const otherAccountFail = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "temporary outage",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: otherAccountFail.rest,
          accessToken: jwtB,
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("temporary outage");
      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("clears legacy unowned location rows before failing when a known account refreshes", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      db.run(
        "insert into datasets__geocoding_bindings (id, dataset_id, country_code) values ('bind-legacy', 'ds-1', 'GB');",
      );
      db.run(
        "insert into datasets__geocoded_addresses (id, dataset_id, address_key, address_text, latitude, longitude) values ('addr-legacy', 'ds-1', '10 example lane', '10 Example Lane', 40.7128, -74.006);",
      );

      const failedRefresh = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "offline",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: failedRefresh.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("offline");

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("clears legacy unowned location rows before failing when accountId is undefined and accessToken is opaque", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      db.run(
        "insert into datasets__geocoding_bindings (id, dataset_id, country_code) values ('bind-legacy', 'ds-1', 'GB');",
      );
      db.run(
        "insert into datasets__geocoded_addresses (id, dataset_id, address_key, address_text, latitude, longitude) values ('addr-legacy', 'ds-1', '10 example lane', '10 Example Lane', 40.7128, -74.006);",
      );

      const failedRefresh = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "offline",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: failedRefresh.rest,
          accessToken: "opaque-non-jwt-token",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("offline");

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("falls back to JWT sub when accountId is blank whitespace", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      const jwtA = makeSyntheticJwtWithSub("account-a");
      const jwtB = makeSyntheticJwtWithSub("account-b");
      await seedLocationMirrorAccountA({
        db,
        accessToken: jwtA,
        accountId: "   ",
      });

      const sameAccountFail = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "temporary outage",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: sameAccountFail.rest,
          accessToken: jwtA,
          accountId: "   ",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("temporary outage");
      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);

      const otherAccountFail = makeFailingRest({
        failOnTable: "datasets__geocoding_bindings",
        errorMessage: "temporary outage",
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: otherAccountFail.rest,
          accessToken: jwtB,
          accountId: "   ",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("temporary outage");
      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("skips committing stale location mirror rows and owner when shouldCommit turns false mid-fetch", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });
      const fetchStarted = makeDeferred();
      const addressFetchGate = makeDeferred();
      let allowCommit = true;

      const refreshPromise = SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: {
          selectAll: async (
            options: Readonly<{ table: string; accessToken: string }>,
          ) => {
            if (options.table === "datasets__geocoding_bindings") {
              return [makeSampleBindingA()];
            }
            fetchStarted.resolve();
            await addressFetchGate.promise;
            return [makeSampleAddressA()];
          },
        },
        accessToken: "token-a",
        accountId: "account-a",
        tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        shouldCommit: () => {
          return allowCommit;
        },
      });

      await fetchStarted.promise;
      allowCommit = false;
      SnapshotBootstrap.clearLocationMirrorTables(db);
      addressFetchGate.resolve();
      await refreshPromise;

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
      expect(readLocationOwnerRows(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("clears prior owned location rows when clearLocationMirrorIfAccountChanged receives undefined accountId", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });
      SnapshotBootstrap.clearLocationMirrorIfAccountChanged({
        db,
        accountId: undefined,
      });
      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("keeps PRAGMA foreign_keys ON during async fetches and across overlapping bootstrap runs", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      const run1Started = makeDeferred();
      const run1Gate = makeDeferred();
      let fkDuringRun1Fetch: number | undefined;
      let allowRun1 = true;

      const run1 = SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: {
          selectAll: async () => {
            fkDuringRun1Fetch = readForeignKeysPragma(db);
            run1Started.resolve();
            await run1Gate.promise;
            return [makeSampleBindingA()];
          },
        },
        accessToken: "token-a",
        accountId: "account-a",
        tables: ["datasets__geocoding_bindings"],
        shouldCommit: () => {
          return allowRun1;
        },
      });

      await run1Started.promise;
      expect(fkDuringRun1Fetch).toBe(1);

      allowRun1 = false;
      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: {
          selectAll: async () => {
            return [makeSampleBindingA()];
          },
        },
        accessToken: "token-b",
        accountId: "account-b",
        tables: ["datasets__geocoding_bindings"],
      });

      run1Gate.resolve();
      await run1;
      expect(readForeignKeysPragma(db)).toBe(1);
    } finally {
      db.close();
    }
  });

  it("treats clearLocationMirrorTables as a no-op when location tables do not exist yet", () => {
    const db = openSqliteDatabase(join(dir, "minimal.sqlite"));
    try {
      runMigrations(db, [
        {
          name: "001_only_datasets.sql",
          sql: "create table datasets (id text primary key not null, name text not null);",
        },
      ]);
      db.run("insert into datasets (id, name) values ('ds-1', 'Example');");
      SnapshotBootstrap.clearLocationMirrorTables(db);
      expect(readDatasetRows(db)).toEqual([{ id: "ds-1", name: "Example" }]);
    } finally {
      db.close();
    }
  });
});
