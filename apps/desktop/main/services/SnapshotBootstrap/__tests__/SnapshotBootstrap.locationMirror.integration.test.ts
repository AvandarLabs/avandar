/*
 * Integration tests for atomic replacement, revocation clearing, and
 * same-account offline preservation on location mirror tables.
 */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSupabaseRestClient } from "../../createSupabaseRestClient/createSupabaseRestClient";
import { SnapshotBootstrap } from "../SnapshotBootstrap";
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
import type { SupabaseRestClientFactory } from "../../createSupabaseRestClient/createSupabaseRestClient";

type FakeKeysetPage = Readonly<{
  data: Array<Record<string, unknown>> | null;
  error: null;
}>;

function _makeKeysetSelectQuery(
  nextPage: () => Promise<FakeKeysetPage>,
): ReturnType<
  ReturnType<ReturnType<SupabaseRestClientFactory>["from"]>["select"]
> {
  return {
    range: () => {
      return nextPage();
    },
    order: () => {
      return {
        gt: () => {
          return {
            limit: () => {
              return nextPage();
            },
          };
        },
        limit: () => {
          return nextPage();
        },
      };
    },
  };
}

function _makeKeysetClientFactory(
  pagesByTable: Readonly<Record<string, readonly FakeKeysetPage[]>>,
): SupabaseRestClientFactory {
  const cursors = new Map<string, number>();
  return () => {
    return {
      from: (table) => {
        return {
          select: () => {
            return _makeKeysetSelectQuery(() => {
              const index = cursors.get(table) ?? 0;
              cursors.set(table, index + 1);
              return Promise.resolve(
                pagesByTable[table]?.[index] ?? { data: [], error: null },
              );
            });
          },
        };
      },
    };
  };
}

describe("SnapshotBootstrap.bootstrapSnapshotIfNeeded location mirror refresh", () => {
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
      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: revoked.rest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
      });

      expect(revoked.calls).toEqual([
        ...SnapshotBootstrap.LOCATION_MIRROR_TABLES,
      ]);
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
      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: refreshed.rest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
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
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: brokenBatch.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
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
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: partialFailure.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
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
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: failedNonLocation.rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("datasets loader failed");

      expect(failedNonLocation.calls).toEqual([
        "datasets",
        ...SnapshotBootstrap.LOCATION_MIRROR_TABLES,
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
        selectAll: async (
          options: Readonly<{ table: string; accessToken: string }>,
        ) => {
          calls.push(options.table);
          if (options.table === "datasets") {
            throw new Error("datasets loader failed");
          }
          if (options.table === "datasets__geocoded_addresses") {
            throw new Error("location fetch failed");
          }
          return [makeSampleBindingB()];
        },
      };
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: ["datasets", ...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("location fetch failed");

      expect(calls).toEqual([
        "datasets",
        ...SnapshotBootstrap.LOCATION_MIRROR_TABLES,
      ]);
      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);
    } finally {
      db.close();
    }
  });

  it("rejects null location keyset pages while preserving prior rows and still clears on genuine empty arrays", async () => {
    const db = openLocationMirrorTestDb(dir);
    try {
      await seedLocationMirrorAccountA({ db, accountId: "account-a" });

      const nullPageRest = createSupabaseRestClient({
        url: "https://example.supabase.test",
        anonKey: "anon-key",
        pageSize: 2,
        createClientFn: _makeKeysetClientFactory({
          datasets__geocoding_bindings: [
            { data: [makeSampleBindingB()], error: null },
          ],
          datasets__geocoded_addresses: [{ data: null, error: null }],
        }),
      });
      await expect(
        SnapshotBootstrap.bootstrapSnapshotIfNeeded({
          db,
          rest: nullPageRest,
          accessToken: "token-a",
          accountId: "account-a",
          tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
        }),
      ).rejects.toThrow("expected array response");

      expect(readLocationBindings(db)).toEqual([makeSampleBindingA()]);
      expect(readLocationAddresses(db)).toEqual([makeSampleAddressA()]);

      const emptyPagesRest = createSupabaseRestClient({
        url: "https://example.supabase.test",
        anonKey: "anon-key",
        pageSize: 2,
        createClientFn: _makeKeysetClientFactory({
          datasets__geocoding_bindings: [{ data: [], error: null }],
          datasets__geocoded_addresses: [{ data: [], error: null }],
        }),
      });
      await SnapshotBootstrap.bootstrapSnapshotIfNeeded({
        db,
        rest: emptyPagesRest,
        accessToken: "token-a",
        accountId: "account-a",
        tables: [...SnapshotBootstrap.LOCATION_MIRROR_TABLES],
      });

      expect(readLocationBindings(db)).toEqual([]);
      expect(readLocationAddresses(db)).toEqual([]);
    } finally {
      db.close();
    }
  });
});
