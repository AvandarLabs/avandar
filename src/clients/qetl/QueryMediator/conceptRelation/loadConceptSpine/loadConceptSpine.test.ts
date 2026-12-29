import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
const CONCEPT_REF = { kind: "concept", id: CONCEPT_ID } as const;
const SPINE_TABLE = `concept_${CONCEPT_ID}__individuals`;

const { dropTableViewAndFileMock, loadCsvMock, runRawQueryMock } = vi.hoisted(
  () => {
    return {
      dropTableViewAndFileMock: vi.fn(),
      loadCsvMock: vi.fn(),
      runRawQueryMock: vi.fn(),
    };
  },
);

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      loadCsv: loadCsvMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

// A lease is opaque to this module; it only has to be handed through unchanged.
const LEASE = createPartialDoubleForTest<DatasetDuckDbLease>({
  datasetIds: new Set([SPINE_TABLE]),
});

beforeEach(() => {
  vi.clearAllMocks();
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  loadCsvMock.mockResolvedValue({});
  runRawQueryMock.mockResolvedValue({ data: [] });
});

describe("getConceptSpineTableNameFromRef", () => {
  // The name deliberately keeps the `concept_` prefix so `fromTableName` strips
  // it, then fails the uuid test on `<id>__individuals` and resolves to
  // undefined. A name that resolved to a relation would make the analyzer treat
  // the spine as a queryable relation and try to load it.
  it("names the spine so it does not resolve back to a relation", async () => {
    const { getConceptSpineTableNameFromRef } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");
    const { RelationRef } =
      await import("$/models/relations/RelationRef/RelationRef");

    const spineTableName = getConceptSpineTableNameFromRef(CONCEPT_REF);

    expect(spineTableName).toBe(SPINE_TABLE);
    expect(RelationRef.fromTableName(spineTableName)).toBeUndefined();
  });
});

describe("loadConceptSpine", () => {
  it("loads each record's id and status as CSV text, both pinned to VARCHAR", async () => {
    const { loadConceptSpine } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");

    const spineTableName = await loadConceptSpine({
      ref: CONCEPT_REF,
      spineRows: [
        { externalId: "p1", statusName: "Active" },
        { externalId: "Brien, O", statusName: "Closed, no action" },
      ],
      datasetDuckDbLease: LEASE,
    });

    expect(spineTableName).toBe(SPINE_TABLE);
    expect(loadCsvMock).toHaveBeenCalledWith({
      tableName: SPINE_TABLE,
      fileText: 'external_id,status\np1,Active\n"Brien, O","Closed, no action"',
      columns: [
        ["external_id", "VARCHAR"],
        ["status", "VARCHAR"],
      ],
      datasetDuckDbLease: LEASE,
    });
  });

  // The obligation `toCsvColumn` hands over. DuckDB maps a quoted empty CSV
  // field to NULL, so an empty id keeps its row but loses its key, and every
  // attribute of that individual comes back NULL: it reads as "we know nothing
  // about them" rather than as the data error it is.
  it("refuses an empty external id rather than loading a NULL key", async () => {
    const { loadConceptSpine } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");

    await expect(
      loadConceptSpine({
        ref: CONCEPT_REF,
        spineRows: [
          { externalId: "p1", statusName: "Active" },
          { externalId: "", statusName: "Active" },
          { externalId: "p3", statusName: "Active" },
        ],
        datasetDuckDbLease: LEASE,
      }),
    ).rejects.toThrow(/1 individual\(s\) with an empty external_id/);
    expect(loadCsvMock).not.toHaveBeenCalled();
  });

  // A concept with no individuals is an ordinary state, not an error: nobody
  // has generated them yet. `loadCsv` throws on a zero-row file by design, so
  // the empty case takes its own path and answers with an empty relation.
  it("creates an empty spine with both typed columns for a concept with no individuals", async () => {
    const { loadConceptSpine } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");

    await loadConceptSpine({
      ref: CONCEPT_REF,
      spineRows: [],
      datasetDuckDbLease: LEASE,
    });

    expect(loadCsvMock).not.toHaveBeenCalled();
    // The drop has to come first: a previous non-empty load left a *view* over
    // a registered parquet file, and `CREATE TABLE` over an existing view
    // errors.
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: SPINE_TABLE,
      datasetDuckDbLease: LEASE,
    });
    expect(runRawQueryMock).toHaveBeenCalledWith(
      `CREATE TABLE "${SPINE_TABLE}" ("external_id" VARCHAR, "status" VARCHAR)`,
      { datasetDuckDbLease: LEASE, [TRUSTED_INTERNAL_SQL]: true },
    );
  });

  // A concept spine name is opaque to the fail-closed analyzer so user SQL
  // cannot target it directly. Internal spine creation marks the DDL as
  // trusted internal SQL under the spine's lease.
  it("marks empty-spine DDL as trusted internal SQL because the analyzer rejects the spine name", async () => {
    const { loadConceptSpine } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");
    const { DuckDbSqlAnalyzer } =
      await import("@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer");

    await loadConceptSpine({
      ref: CONCEPT_REF,
      spineRows: [],
      datasetDuckDbLease: LEASE,
    });
    const emittedSql = runRawQueryMock.mock.calls[0]?.[0] as string;
    const queryOptions = runRawQueryMock.mock.calls[0]?.[1] as Record<
      PropertyKey,
      unknown
    >;

    expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(emittedSql)).toEqual({
      kind: "unsafe",
      reason: "uninspectable-source",
      datasetIds: [],
    });
    expect(queryOptions[TRUSTED_INTERNAL_SQL]).toBe(true);
    expect(queryOptions.datasetDuckDbLease).toBe(LEASE);
  });
});
