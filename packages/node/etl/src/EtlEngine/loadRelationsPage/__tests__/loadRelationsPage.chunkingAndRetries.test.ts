import {
  buildApiRelation,
  buildApiRelations,
  buildColumns,
  COLUMN_A,
  COLUMN_B,
  createFailingListingsStore,
  createFixedBudgetThrottle,
  createLoadPageContext,
  createNoWaitThrottle,
  createTransientError,
} from "@etl/EtlEngine/loadRelationsPage/__tests__/loadRelationsPage.fixtures";
import {
  COLUMNS_PER_WRITE,
  loadRelationsPage,
} from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";
import {
  INITIAL_WRITE_BYTE_BUDGET,
  MAX_TRANSIENT_FAILURES,
} from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type { Relation } from "@etl/EtlEngine/EtlEngine.types";
import type { ListingsStore } from "@etl/stores/EtlStores.types";

function _pageOf200Kib(count: number): Relation[] {
  return Array.from({ length: count }, (_, index) => {
    return buildApiRelation(index + 1, { description: "x".repeat(200 * 1024) });
  });
}

describe("loadRelationsPage (chunking, batching, and retries)", () => {
  it("reads 450 relations back in chunks of at most 200", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: buildApiRelations(450),
      context: createLoadPageContext({ listings, objects: undefined }),
    });

    expect(listings.getReadBatchSizes()).toEqual([200, 200, 50]);
  });

  it("keeps earlier chunks written when a later chunk fails", async () => {
    const listings = createInMemoryListingsStore();
    let upsertCalls = 0;
    const failingListings: ListingsStore = {
      ...listings,
      upsertListingsWithColumns: async (entries) => {
        upsertCalls += 1;
        if (upsertCalls === 2) {
          throw new Error("second chunk failed");
        }
        return listings.upsertListingsWithColumns(entries);
      },
    };

    await expect(
      loadRelationsPage({
        relations: buildApiRelations(450),
        context: createLoadPageContext({
          listings: failingListings,
          objects: undefined,
        }),
      }),
    ).rejects.toThrow("second chunk failed");
    expect(
      listings.getRows().map((row) => {
        return row.external_dataset_id;
      }),
    ).toEqual(
      buildApiRelations(200).map((relation) => {
        return relation.externalDatasetId;
      }),
    );
  });

  it("replaces a written relation's whole column set", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [COLUMN_A, COLUMN_B] })],
      context: createLoadPageContext(stores),
    });

    await loadRelationsPage({
      relations: [
        buildApiRelation(1, { displayName: "Renamed", columns: [COLUMN_A] }),
      ],
      context: createLoadPageContext(stores),
    });

    const listingId = listings.getRows()[0]?.id ?? "";
    expect(
      listings.getRelationColumns(listingId)?.map((column) => {
        return column.column_name;
      }),
    ).toEqual(["a"]);
  });

  it("writes every row in the same call as its columns", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: [
        buildApiRelation(1, { columns: [COLUMN_A, COLUMN_B] }),
        buildApiRelation(2, { columns: [COLUMN_B] }),
      ],
      context: createLoadPageContext({ listings, objects: undefined }),
    });

    expect(
      listings.getUpsertBatches().map((batch) => {
        return batch.map(({ row, columns }) => {
          return [
            row.external_dataset_id,
            columns.map((column) => {
              return column.column_name;
            }),
          ];
        });
      }),
    ).toEqual([
      [
        ["ds-001", ["a", "b"]],
        ["ds-002", ["b"]],
      ],
    ]);
  });

  it("starts a new write when the next relation's columns would pass the cap, never splitting one", async () => {
    const listings = createInMemoryListingsStore();
    const halfOfCap = COLUMNS_PER_WRITE / 2;

    await loadRelationsPage({
      relations: [
        buildApiRelation(1, { columns: buildColumns(halfOfCap) }),
        buildApiRelation(2, { columns: buildColumns(halfOfCap) }),
        buildApiRelation(3, { columns: buildColumns(1) }),
        buildApiRelation(4, { columns: buildColumns(COLUMNS_PER_WRITE + 1) }),
        buildApiRelation(5, { columns: buildColumns(1) }),
      ],
      context: createLoadPageContext({ listings, objects: undefined }),
    });

    expect(
      listings.getUpsertBatches().map((batch) => {
        return batch.map(({ row, columns }) => {
          return [row.external_dataset_id, columns.length];
        });
      }),
    ).toEqual([
      [
        ["ds-001", halfOfCap],
        ["ds-002", halfOfCap],
      ],
      [["ds-003", 1]],
      [["ds-004", COLUMNS_PER_WRITE + 1]],
      [["ds-005", 1]],
    ]);
  });

  it("starts a new write when the next relation would pass the byte budget, never splitting one", async () => {
    const listings = createInMemoryListingsStore();
    const underHalfOfBudget = "x".repeat(
      Math.floor(INITIAL_WRITE_BYTE_BUDGET * 0.45),
    );

    await loadRelationsPage({
      relations: [
        buildApiRelation(1, { description: underHalfOfBudget }),
        buildApiRelation(2, { description: underHalfOfBudget }),
        buildApiRelation(3, { description: underHalfOfBudget }),
        buildApiRelation(4, {
          description: "x".repeat(INITIAL_WRITE_BYTE_BUDGET + 1),
        }),
        buildApiRelation(5),
      ],
      context: createLoadPageContext(
        { listings, objects: undefined },
        { writeThrottle: createFixedBudgetThrottle(INITIAL_WRITE_BYTE_BUDGET) },
      ),
    });

    expect(
      listings.getUpsertBatches().map((batch) => {
        return batch.map(({ row }) => {
          return row.external_dataset_id;
        });
      }),
    ).toEqual([["ds-001", "ds-002"], ["ds-003"], ["ds-004"], ["ds-005"]]);
  });

  describe("transient failures", () => {
    it("retries a write that failed, in smaller batches, and writes every listing once, in order", async () => {
      const inMemory = createInMemoryListingsStore();
      const sleeps: number[] = [];
      const attemptSizes: number[] = [];
      const listings: ListingsStore = {
        ...inMemory,
        upsertListingsWithColumns: async (entries) => {
          attemptSizes.push(entries.length);
          if (attemptSizes.length === 1) {
            throw createTransientError();
          }
          return await inMemory.upsertListingsWithColumns(entries);
        },
      };

      const result = await loadRelationsPage({
        relations: _pageOf200Kib(12),
        context: createLoadPageContext(
          { listings, objects: undefined },
          { writeThrottle: createNoWaitThrottle(sleeps) },
        ),
      });

      const batches = inMemory.getUpsertBatches().map((batch) => {
        return batch.map(({ row }) => {
          return row.external_dataset_id;
        });
      });
      expect(result).toEqual({ written: 12, unchanged: 0 });
      expect(batches.flat()).toEqual(
        Array.from({ length: 12 }, (_, index) => {
          return `ds-${String(index + 1).padStart(3, "0")}`;
        }),
      );
      // 10 listings of about 200 KiB fill the 2 MiB starting budget. The
      // failure quarters it to 512 KiB, so the retry takes 2.
      expect(attemptSizes.slice(0, 2)).toEqual([10, 2]);
      expect(sleeps).toHaveLength(1);
    });

    it("retries a read that failed", async () => {
      const listings = createFailingListingsStore({
        listings: createInMemoryListingsStore(),
        method: "readRowsMatching",
        failures: 2,
        error: createTransientError,
      });

      const result = await loadRelationsPage({
        relations: buildApiRelations(3),
        context: createLoadPageContext({ listings, objects: undefined }),
      });

      expect(result).toEqual({ written: 3, unchanged: 0 });
    });

    it("fails the page after the last allowed failure in a row, having written nothing", async () => {
      const inMemory = createInMemoryListingsStore();
      const listings = createFailingListingsStore({
        listings: inMemory,
        method: "upsertListingsWithColumns",
        failures: MAX_TRANSIENT_FAILURES,
        error: createTransientError,
      });

      const failure = loadRelationsPage({
        relations: buildApiRelations(3),
        context: createLoadPageContext({ listings, objects: undefined }),
      });

      await expect(failure).rejects.toThrow(
        `Gave up after ${String(MAX_TRANSIENT_FAILURES)} transient failures in a row`,
      );
      expect(inMemory.getUpsertBatches()).toEqual([]);
    });

    it("does not retry a failure that is not transient", async () => {
      const sleeps: number[] = [];
      const listings = createFailingListingsStore({
        listings: createInMemoryListingsStore(),
        method: "upsertListingsWithColumns",
        failures: 1,
        error: () => {
          return new Error("duplicate key");
        },
      });

      const failure = loadRelationsPage({
        relations: buildApiRelations(3),
        context: createLoadPageContext(
          { listings, objects: undefined },
          { writeThrottle: createNoWaitThrottle(sleeps) },
        ),
      });

      await expect(failure).rejects.toThrow("duplicate key");
      expect(sleeps).toEqual([]);
    });
  });
});
