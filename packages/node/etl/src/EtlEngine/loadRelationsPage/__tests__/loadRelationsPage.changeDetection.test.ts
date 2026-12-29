import { prop } from "@avandar/utils";
import {
  createCrawlMetricsRecorder,
  SYSTEM_CLOCK,
} from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import {
  buildApiRelation,
  buildApiRelations,
  COLUMN_A,
  COLUMN_B,
  createLoadPageContext,
} from "@etl/EtlEngine/loadRelationsPage/__tests__/loadRelationsPage.fixtures";
import { loadRelationsPage } from "@etl/EtlEngine/loadRelationsPage/loadRelationsPage";
import { createInMemoryListingsStore } from "@etl/stores/InMemoryListingsStore/createInMemoryListingsStore";
import { describe, expect, it } from "vitest";
import type {
  EtlClock,
  EtlPipelineRunId,
} from "@etl/EtlEngine/EtlEngine.types";

describe("loadRelationsPage (metrics, change detection, and scopes)", () => {
  it("counts the listings and columns it considered and wrote, the widest listing, and source sizes", async () => {
    const listings = createInMemoryListingsStore();
    const metrics = createCrawlMetricsRecorder(SYSTEM_CLOCK);
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [COLUMN_A] })],
      context: createLoadPageContext(stores),
    });

    await loadRelationsPage({
      relations: [
        buildApiRelation(1, { columns: [COLUMN_A] }),
        buildApiRelation(2, {
          columns: [COLUMN_A, COLUMN_B],
          sourceSizeBytes: 300,
        }),
      ],
      context: createLoadPageContext(stores, { metrics }),
    });

    expect(
      metrics.snapshot({
        connectionsFetched: 0,
        relationsWritten: 0,
        relationsUnchanged: 0,
      }).denominators,
    ).toMatchObject({
      listingsConsidered: 2,
      columnsConsidered: 3,
      columnsWritten: 2,
      maxColumnsPerListing: 2,
      writeBatches: 1,
      sourceBytesReported: 300,
    });
  });

  it("times reading stored rows and each write batch", async () => {
    let elapsedMs = 0;
    const tickingClock: EtlClock = {
      now: () => {
        return new Date(elapsedMs);
      },
      monotonicMs: () => {
        elapsedMs += 1;
        return elapsedMs;
      },
    };
    const metrics = createCrawlMetricsRecorder(tickingClock);

    await loadRelationsPage({
      relations: [buildApiRelation(1)],
      context: createLoadPageContext(
        { listings: createInMemoryListingsStore(), objects: undefined },
        { metrics },
      ),
    });

    const { timings } = metrics.snapshot({
      connectionsFetched: 0,
      relationsWritten: 0,
      relationsUnchanged: 0,
    });
    expect([timings.loadReadMs > 0, timings.loadWriteMs > 0]).toEqual([
      true,
      true,
    ]);
  });

  it("writes nothing when the same page is loaded again", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: buildApiRelations(3),
      context: createLoadPageContext(stores),
    });

    const result = await loadRelationsPage({
      relations: buildApiRelations(3),
      context: createLoadPageContext(stores),
    });

    expect([result, listings.getUpsertBatches().length]).toEqual([
      { written: 0, unchanged: 3 },
      1,
    ]);
  });

  it("rewrites a relation whose mapping changed", async () => {
    const stores = {
      listings: createInMemoryListingsStore(),
      objects: undefined,
    };
    await loadRelationsPage({
      relations: [buildApiRelation(1)],
      context: createLoadPageContext(stores),
    });

    const result = await loadRelationsPage({
      relations: [buildApiRelation(1, { displayName: "Renamed" })],
      context: createLoadPageContext(stores),
    });

    expect(result).toEqual({ written: 1, unchanged: 0 });
  });

  it("rewrites a relation whose only change is its companions, storing them", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    const companions = [
      {
        kind: "lookup" as const,
        externalDatasetId: "DIMENSION/COUNTRY",
        apiResourceId: "DIMENSION/COUNTRY/DimensionValues",
        joinOn: [{ column: "SpatialDim", companionColumn: "Code" }],
      },
    ];
    await loadRelationsPage({
      relations: [buildApiRelation(1)],
      context: createLoadPageContext(stores),
    });

    const result = await loadRelationsPage({
      relations: [buildApiRelation(1, { companions })],
      context: createLoadPageContext(stores),
    });

    expect([result, listings.getRows()[0]?.companion_listings]).toEqual([
      { written: 1, unchanged: 0 },
      companions,
    ]);
  });

  it("counts a row as unchanged when only the run and sync time differ", async () => {
    const stores = {
      listings: createInMemoryListingsStore(),
      objects: undefined,
    };
    await loadRelationsPage({
      relations: [buildApiRelation(1)],
      context: createLoadPageContext(stores),
    });

    const result = await loadRelationsPage({
      relations: [buildApiRelation(1)],
      context: createLoadPageContext(stores, {
        pipelineRunId:
          "00000000-0000-4000-8000-000000000002" as EtlPipelineRunId,
        syncedAt: new Date("2026-10-21T12:00:00.000Z"),
      }),
    });

    expect(result).toEqual({ written: 0, unchanged: 1 });
  });

  it("records the page's scope on a new row", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(
        { listings, objects: undefined },
        { scopeKey: "x" },
      ),
    });

    expect(listings.getRows().map(prop("pipeline_scope_keys"))).toEqual([
      ["x"],
    ]);
  });

  it("adds a second scope's key to a row another scope wrote, once", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "x" }),
    });

    const second = await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "y" }),
    });
    const third = await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "y" }),
    });

    expect([second, third, listings.getRows()[0]?.pipeline_scope_keys]).toEqual(
      [{ written: 1, unchanged: 0 }, { written: 0, unchanged: 1 }, ["x", "y"]],
    );
  });

  it("keeps the stored order of a row's scope keys", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "y" }),
    });
    await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "x" }),
    });

    const result = await loadRelationsPage({
      relations: buildApiRelations(1),
      context: createLoadPageContext(stores, { scopeKey: "y" }),
    });

    expect([result, listings.getRows()[0]?.pipeline_scope_keys]).toEqual([
      { written: 0, unchanged: 1 },
      ["y", "x"],
    ]);
  });

  it("writes an API relation with no columns, with an empty column set", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [] })],
      context: createLoadPageContext({ listings, objects: undefined }),
    });

    const [row] = listings.getRows();
    expect([
      row?.external_dataset_id,
      listings.getRelationColumns(row?.id ?? ""),
    ]).toEqual(["ds-001", []]);
  });

  it("writes nothing when a relation with columns is loaded again", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    const relation = buildApiRelation(1, { columns: [COLUMN_A] });
    await loadRelationsPage({
      relations: [relation],
      context: createLoadPageContext(stores),
    });
    const upsertCallsBefore = listings.getUpsertBatches().length;

    const result = await loadRelationsPage({
      relations: [relation],
      context: createLoadPageContext(stores),
    });

    expect([result, listings.getUpsertBatches().length]).toEqual([
      { written: 0, unchanged: 1 },
      upsertCallsBefore,
    ]);
  });

  it("stores a fingerprint of the relation's columns in its metadata", async () => {
    const listings = createInMemoryListingsStore();

    await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [COLUMN_A] })],
      context: createLoadPageContext({ listings, objects: undefined }),
    });

    expect(listings.getRows()[0]?.metadata).toEqual({
      relation_columns_sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
  });

  it("rewrites a relation whose only change is its columns", async () => {
    const listings = createInMemoryListingsStore();
    const stores = { listings, objects: undefined };
    await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [COLUMN_A, COLUMN_B] })],
      context: createLoadPageContext(stores),
    });

    const result = await loadRelationsPage({
      relations: [buildApiRelation(1, { columns: [COLUMN_A] })],
      context: createLoadPageContext(stores),
    });

    expect(result).toEqual({ written: 1, unchanged: 0 });
  });

  it("rejects a page that repeats a listing key before reading or writing", async () => {
    const listings = createInMemoryListingsStore();

    await expect(
      loadRelationsPage({
        relations: [
          buildApiRelation(1),
          buildApiRelation(1, { displayName: "Dataset 1 again" }),
        ],
        context: createLoadPageContext({ listings, objects: undefined }),
      }),
    ).rejects.toThrow(
      'Relations "Dataset 1" (external dataset id "ds-001") and "Dataset 1 again" (external dataset id "ds-001") share the listing key ["api_resource","socrata","https://data.cityofnewyork.us","ds-001","ds-001"]',
    );
    expect([listings.getReadBatchSizes(), listings.getUpsertBatches()]).toEqual(
      [[], []],
    );
  });
});
