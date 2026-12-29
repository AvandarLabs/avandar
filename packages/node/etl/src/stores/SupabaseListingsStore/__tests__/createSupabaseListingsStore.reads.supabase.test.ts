import { randomUUID } from "node:crypto";
import { isListingRowUnchanged } from "@etl/EtlEngine/isListingRowUnchanged/isListingRowUnchanged";
import {
  buildApiRow,
  buildParquetRow,
  buildResourceRows,
  getSortedResourceIds,
  listingsStore,
  registerFixtureCleanupHooks,
  upsertFixtureRows,
} from "@etl/stores/SupabaseListingsStore/__tests__/createSupabaseListingsStore.fixtures";
import { describe, expect, it } from "vitest";
import { prop } from "@avandar/utils";

registerFixtureCleanupHooks();

describe("createSupabaseListingsStore (reads and round-trips)", () => {
  it("reads back a written row that the change check sees as unchanged", async () => {
    const row = buildApiRow();
    await upsertFixtureRows([row]);

    const [stored] = await listingsStore.readRowsMatching([row]);

    expect(
      stored !== undefined && isListingRowUnchanged({ stored, candidate: row }),
    ).toBe(true);
  });

  it("round-trips a row's scope keys in order", async () => {
    await upsertFixtureRows([
      buildApiRow({ pipeline_scope_keys: ["format:csv", "category:health"] }),
    ]);

    const [stored] = await listingsStore.readRowsMatching([buildApiRow()]);

    expect(stored?.pipeline_scope_keys).toEqual([
      "format:csv",
      "category:health",
    ]);
  });

  it("returns one stored row when the same key is asked for twice", async () => {
    const row = buildApiRow();
    await upsertFixtureRows([row]);

    const stored = await listingsStore.readRowsMatching([row, row]);

    expect(stored).toHaveLength(1);
  });

  it("reads exactly the 2 asked-for resources of a dataset that has 5", async () => {
    const rows = buildResourceRows({
      datasetId: "etl-fixture-dataset",
      count: 5,
    });
    await upsertFixtureRows(rows);
    const wanted = rows.filter((_, index) => {
      return index === 1 || index === 3;
    });

    const stored = await listingsStore.readRowsMatching(wanted);

    expect(getSortedResourceIds(stored)).toEqual(getSortedResourceIds(wanted));
  });

  it("reads every resource of a dataset with more resources than one response holds", async () => {
    // PostgREST returns at most 1000 rows per request, without an error.
    const rows = buildResourceRows({
      datasetId: "etl-fixture-dataset",
      count: 1001,
    });
    await upsertFixtureRows(rows.slice(0, 1000));
    await upsertFixtureRows(rows.slice(1000));

    const stored = await listingsStore.readRowsMatching(rows);

    expect(stored).toHaveLength(1001);
  });

  it("reads back every row of a 200-row chunk whose ids are 100 characters", async () => {
    // 100 characters is CKAN's longest dataset name, and HDX listings use the
    // name as `external_dataset_id`. Resource ids get the same length, to
    // leave room beyond CKAN's 36-character resource UUIDs.
    const rows = Array.from({ length: 200 }, () => {
      return buildApiRow({
        external_dataset_id: `etl-fixture-${randomUUID()}`.padEnd(100, "x"),
        api_resource_id: `etl-fixture-${randomUUID()}`.padEnd(100, "y"),
      });
    });
    await upsertFixtureRows(rows);

    const stored = await listingsStore.readRowsMatching(rows);

    expect(stored).toHaveLength(200);
  });

  it("reads a Parquet listing back by its pipeline and file name", async () => {
    const wanted = buildParquetRow({
      parquet_file_name: "etl-fixture-a.parquet",
    });
    await upsertFixtureRows([
      wanted,
      buildParquetRow({ parquet_file_name: "etl-fixture-b.parquet" }),
    ]);

    const stored = await listingsStore.readRowsMatching([wanted]);

    expect(
      stored.map(prop("parquet_file_name")),
    ).toEqual(["etl-fixture-a.parquet"]);
  });

  it("round-trips a row with every contract column set", async () => {
    const row = buildApiRow({
      external_service_name: "Fixture API",
      source_url: "https://etl-fixture.invalid/source",
      license: "CC-BY-4.0",
      update_frequency: "daily",
      description: "A description",
      notes: "Some notes",
      coverage_start_date: "2020-01-01T00:00:00.000Z",
      coverage_end_date: "2021-01-01T00:00:00.000Z",
    });
    await upsertFixtureRows([row]);

    const [stored] = await listingsStore.readRowsMatching([row]);

    expect(
      stored !== undefined && isListingRowUnchanged({ stored, candidate: row }),
    ).toBe(true);
  });
});
