// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { Dexie } from "dexie";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DATASET_A,
  DATASET_B,
  makeWorkspaceCacheWrite,
  OTHER_WORKSPACE_PRINCIPAL,
  WORKSPACE_PRINCIPAL,
} from "@/clients/qetl/RelationCache/DexieRelationCache/__tests__/DexieRelationCache.fixtures";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { DexieRelationCacheEviction } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCacheEviction/DexieRelationCacheEviction";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "@/db/dexie/dexieVersions/dexieVersions";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

beforeEach(async () => {
  await db.open();
  await db.RelationCacheEntry.clear();
  await db.RelationCachePayload.clear();
});

afterAll(async () => {
  await db.delete();
});

describe("DexieRelationCache.evict", () => {
  it("lists virtual dataset IDs persisted for one principal", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: {
          relation: { kind: "dataset", id: DATASET_A },
          definition: { kind: "virtual_sql", text: "SELECT 1" },
        },
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: {
          relation: { kind: "dataset", id: DATASET_B },
          definition: undefined,
        },
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: {
          relation: { kind: "dataset", id: DATASET_B },
          principal: OTHER_WORKSPACE_PRINCIPAL,
          definition: { kind: "virtual_sql", text: "SELECT 2" },
        },
      }),
    );
    expect(
      await DexieRelationCacheEviction.getVirtualDatasetIdsFromPrincipal(
        WORKSPACE_PRINCIPAL,
      ),
    ).toEqual([DATASET_A]);
  });

  it("forgets every entry for the given relations and principal, leaving other principals untouched", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: {
          relation: { kind: "dataset", id: DATASET_A },
          principal: OTHER_WORKSPACE_PRINCIPAL,
        },
      }),
    );

    await DexieRelationCache.evict(
      [{ kind: "dataset", id: DATASET_A }],
      WORKSPACE_PRINCIPAL,
    );

    const survivors = await db.RelationCacheEntry.toArray();
    expect(survivors).toHaveLength(1);
    expect(survivors[0]!.principalKey).toBe(OTHER_WORKSPACE_PRINCIPAL);

    const payloads = await db.RelationCachePayload.toArray();
    expect(payloads).toHaveLength(1);
    expect(payloads[0]!.identityKey).toBe(survivors[0]!.identityKey);
  });

  it("reads its candidates and deletes them inside one transaction, so a write can never land between the read and the delete", async () => {
    // Asserts the structural property that closes the revocation race: the
    // read and every delete run inside the same Dexie transaction object.
    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    const transactionsSeen: unknown[] = [];
    const originalWhere = db.RelationCacheEntry.where.bind(
      db.RelationCacheEntry,
    );
    const originalBulkDelete = db.RelationCacheEntry.bulkDelete.bind(
      db.RelationCacheEntry,
    );

    const whereSpy = vi
      .spyOn(db.RelationCacheEntry, "where")
      .mockImplementation((index) => {
        transactionsSeen.push(Dexie.currentTransaction);
        return originalWhere(index);
      });
    const bulkDeleteSpy = vi
      .spyOn(db.RelationCacheEntry, "bulkDelete")
      .mockImplementation((keys) => {
        transactionsSeen.push(Dexie.currentTransaction);
        return originalBulkDelete(keys);
      });

    await DexieRelationCache.evict(
      [{ kind: "dataset", id: DATASET_A }],
      WORKSPACE_PRINCIPAL,
    );

    whereSpy.mockRestore();
    bulkDeleteSpy.mockRestore();

    expect(transactionsSeen).toHaveLength(2);
    transactionsSeen.forEach((transaction) => {
      expect(transaction).toBeTruthy();
    });
    expect(new Set(transactionsSeen).size).toBe(1);
  });
});

describe("DexieRelationCache.evictToBudget", () => {
  it("evicts least-recently-queried entries first and respects the byte budget", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
        columns: "all",
        payload: new Blob(["x".repeat(100)]),
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
        columns: "all",
        payload: new Blob(["y".repeat(100)]),
      }),
    );

    const rows = await db.RelationCacheEntry.toArray();
    const oldest = rows.find((row) => {
      return row.tableName === DATASET_A;
    })!;
    const newest = rows.find((row) => {
      return row.tableName === DATASET_B;
    })!;
    await db.RelationCacheEntry.update(oldest.identityKey, {
      lastQueriedAt: 1_000,
    });
    await db.RelationCacheEntry.update(newest.identityKey, {
      lastQueriedAt: 2_000,
    });

    await DexieRelationCache.evictToBudget(150);

    const survivors = await db.RelationCacheEntry.toArray();
    expect(
      survivors.map((row) => {
        return row.tableName;
      }),
    ).toEqual([DATASET_B]);

    const survivingPayloads = await db.RelationCachePayload.toArray();
    expect(survivingPayloads).toHaveLength(1);
    expect(survivingPayloads[0]!.identityKey).toBe(newest.identityKey);

    const totalBytes = survivors.reduce((sum, row) => {
      return sum + row.byteSize;
    }, 0);
    expect(totalBytes).toBeLessThanOrEqual(150);
  });

  it("never reads a RelationCachePayload row while scanning the budget", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
      }),
    );

    const payloadGet = vi.spyOn(db.RelationCachePayload, "get");
    const payloadToArray = vi.spyOn(db.RelationCachePayload, "toArray");

    await DexieRelationCache.evictToBudget(0);

    expect(payloadGet).not.toHaveBeenCalled();
    expect(payloadToArray).not.toHaveBeenCalled();

    payloadGet.mockRestore();
    payloadToArray.mockRestore();
  });

  it("evicts nothing when stored bytes are already under budget", async () => {
    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    await DexieRelationCache.evictToBudget(1_000_000);

    const survivors = await db.RelationCacheEntry.toArray();
    expect(survivors).toHaveLength(1);
  });

  it("never evicts an excluded entry, even when it is the least-recently-queried and the budget demands eviction", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
        columns: "all",
        payload: new Blob(["x".repeat(100)]),
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
        columns: "all",
        payload: new Blob(["y".repeat(100)]),
      }),
    );

    const rows = await db.RelationCacheEntry.toArray();
    const oldest = rows.find((row) => {
      return row.tableName === DATASET_A;
    })!;
    const newest = rows.find((row) => {
      return row.tableName === DATASET_B;
    })!;
    await db.RelationCacheEntry.update(oldest.identityKey, {
      lastQueriedAt: 1_000,
    });
    await db.RelationCacheEntry.update(newest.identityKey, {
      lastQueriedAt: 2_000,
    });

    await DexieRelationCache.evictToBudget(0, new Set([oldest.identityKey]));

    const survivors = await db.RelationCacheEntry.toArray();
    expect(
      survivors.map((row) => {
        return row.identityKey;
      }),
    ).toEqual([oldest.identityKey]);
  });

  it("evicts what it can and returns, without looping or throwing, when every entry is excluded and the budget is still exceeded", async () => {
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_A } },
        payload: new Blob(["x".repeat(100)]),
      }),
    );
    await DexieRelationCache.write(
      makeWorkspaceCacheWrite({
        identity: { relation: { kind: "dataset", id: DATASET_B } },
        payload: new Blob(["y".repeat(100)]),
      }),
    );
    const rows = await db.RelationCacheEntry.toArray();
    const allIdentityKeys = new Set(
      rows.map((row) => {
        return row.identityKey;
      }),
    );

    await expect(
      DexieRelationCache.evictToBudget(0, allIdentityKeys),
    ).resolves.toBeUndefined();

    const survivors = await db.RelationCacheEntry.toArray();
    expect(survivors).toHaveLength(2);
  });

  it("reads its candidates and deletes them inside one transaction, so a write can never land between the read and the delete", async () => {
    // Asserts the structural property that closes the race: the read and the
    // delete run inside the same Dexie transaction.
    await DexieRelationCache.write(makeWorkspaceCacheWrite());

    const transactionsSeen: unknown[] = [];
    const originalOrderBy = db.RelationCacheEntry.orderBy.bind(
      db.RelationCacheEntry,
    );
    const originalBulkDelete = db.RelationCacheEntry.bulkDelete.bind(
      db.RelationCacheEntry,
    );

    const orderBySpy = vi
      .spyOn(db.RelationCacheEntry, "orderBy")
      .mockImplementation((index) => {
        transactionsSeen.push(Dexie.currentTransaction);
        return originalOrderBy(index);
      });
    const bulkDeleteSpy = vi
      .spyOn(db.RelationCacheEntry, "bulkDelete")
      .mockImplementation((keys) => {
        transactionsSeen.push(Dexie.currentTransaction);
        return originalBulkDelete(keys);
      });

    await DexieRelationCache.evictToBudget(0);

    orderBySpy.mockRestore();
    bulkDeleteSpy.mockRestore();

    expect(transactionsSeen).toHaveLength(2);
    transactionsSeen.forEach((transaction) => {
      expect(transaction).toBeTruthy();
    });
    expect(new Set(transactionsSeen).size).toBe(1);
  });
});
