/*
 * Integration tests for atomic replacement, revocation clearing, and
 * same-account offline preservation on location mirror tables.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bootstrapSnapshotIfNeeded,
  LOCATION_MIRROR_TABLES,
} from "../SnapshotBootstrap";
import {
  makeFailingRest,
  makeRest,
  makeSampleAddressA,
  makeSampleAddressB,
  makeSampleBindingA,
  makeSampleBindingB,
  makeSampleDatasetA,
  openLocationMirrorTestDb,
  readDatasetRows,
  readLocationAddresses,
  readLocationBindings,
  seedLocationMirrorAccountA,
} from "./SnapshotBootstrap.fixtures";

describe("bootstrapSnapshotIfNeeded location mirror refresh", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ava-loc-mirror-test-"));
  });

  afterEach(() => {
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
      dir = "";
    }
  });

  it("clears prior location rows on an empty successful refresh while keeping non-location tables untouched", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({
        db,
        includeDatasets: true,
        accountId: "account-a",
      });

      const revoked = makeRest({
        datasets: [],
        datasets__geocoding_bindings: [],
        datasets__geocoded_addresses: [],
      });
      await bootstrapSnapshotIfNeeded({
        db,
        rest: revoked.rest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: ["datasets", ...LOCATION_MIRROR_TABLES],
      });

      expect(revoked.calls).toEqual([...LOCATION_MIRROR_TABLES]);
      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
      expect(readDatasetRows(db)).toEqual([makeSampleDatasetA()]);
    } finally {
      db.close();
    }
  });

  it("replaces prior location rows atomically on a non-empty refresh", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const refreshed = makeRest({
        datasets__geocoding_bindings: [makeSampleBindingB()],
        datasets__geocoded_addresses: [makeSampleAddressB()],
      });
      await bootstrapSnapshotIfNeeded({
        db,
        rest: refreshed.rest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: [...LOCATION_MIRROR_TABLES],
      });

      expect(readLocationBindings(db)).toEqual([makeSampleBindingB()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressB()]);
    } finally {
      db.close();
    }
  });

  it("rolls back both location tables when an insert fails mid-batch during replacement", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const brokenBatch = makeRest({
        datasets__geocoding_bindings: [makeSampleBindingB()],
        datasets__geocoded_addresses: [
          makeSampleAddressB(),
          { ...makeSampleAddressB(), id: null, address_key: "broken-row" },
        ],
      });
      await expect(
        bootstrapSnapshotIfNeeded({
          db,
          rest: brokenBatch.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow();

      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);
    } finally {
      db.close();
    }
  });

  it("preserves both location tables for the same account when the second table fetch fails", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const partialFailure = makeFailingRest({
        responsesByTable: {
          datasets__geocoding_bindings: [makeSampleBindingB()],
        },
        failOnTable: "datasets__geocoded_addresses",
        errorMessage: "network timeout",
      });
      await expect(
        bootstrapSnapshotIfNeeded({
          db,
          rest: partialFailure.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("network timeout");

      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);
    } finally {
      db.close();
    }
  });

  it("fetches and clears both location tables for the same account even when an unrelated table fetch fails", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const failedNonLocation = makeFailingRest({
        failOnTable: "datasets",
        errorMessage: "datasets loader failed",
        responsesByTable: {
          datasets__geocoding_bindings: [],
          datasets__geocoded_addresses: [],
        },
      });
      await expect(
        bootstrapSnapshotIfNeeded({
          db,
          rest: failedNonLocation.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: ["datasets", ...LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("datasets loader failed");

      expect(failedNonLocation.calls).toEqual([
        "datasets",
        ...LOCATION_MIRROR_TABLES,
      ]);
      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("preserves prior same-account location rows and rejects when both an unrelated table fetch and a location fetch fail", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const calls: string[] = [];
      const rest = {
        selectAll: async (table: string) => {
          calls.push(table);
          if (table === "datasets") {
            throw new Error("datasets loader failed");
          }
          if (table === "datasets__geocoded_addresses") {
            throw new Error("location fetch failed");
          }
          return [makeSampleBindingB()];
        },
      };
      await expect(
        bootstrapSnapshotIfNeeded({
          db,
          rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: ["datasets", ...LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("location fetch failed");

      expect(calls).toEqual(["datasets", ...LOCATION_MIRROR_TABLES]);
      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);
    } finally {
      db.close();
    }
  });
});
