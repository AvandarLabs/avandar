/**
 * Tests for the DuckDB staging table SQL and lifecycle in
 * `generateIndividuals`: prefixed table naming, cleanup on success and error,
 * dataset readability, and label ordering expressions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import {
  CONCEPT_ID,
  DATASET_ID,
  EXTERNAL_ID_COLUMN_ID,
  makeConcept,
  makeDatasetColumn,
  NAME_COLUMN_ID,
  STAGING_TABLE,
} from "@/views/OntologyDesignerApp/ConceptMetaView/generateIndividuals/__tests__/generateIndividuals.fixtures";
import { generateIndividuals } from "@/views/OntologyDesignerApp/ConceptMetaView/generateIndividuals/generateIndividuals";

const {
  runQueryMock,
  forEachQueryPageMock,
  getAllDatasetColumnsMock,
  bulkInsertMock,
  getAllIndividualsMock,
} = vi.hoisted(() => {
  return {
    runQueryMock: vi.fn(),
    forEachQueryPageMock: vi.fn(),
    getAllDatasetColumnsMock: vi.fn(),
    bulkInsertMock: vi.fn(),
    getAllIndividualsMock: vi.fn(),
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { forEachQueryPage: forEachQueryPageMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getAllDatasetColumnsMock } };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return {
    IndividualClient: {
      getAll: getAllIndividualsMock,
      crudFunctions: { bulkInsert: bulkInsertMock },
    },
  };
});

function _getRunSqlStatements(): string[] {
  return runQueryMock.mock.calls.map((call) => {
    return (call[0] as { rawSql: string }).rawSql;
  });
}

describe("generateIndividuals staging SQL", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAllDatasetColumnsMock.mockResolvedValue([
      makeDatasetColumn(EXTERNAL_ID_COLUMN_ID, "person_id"),
      makeDatasetColumn(NAME_COLUMN_ID, "full_name"),
    ]);
    forEachQueryPageMock.mockResolvedValue({ numPages: 0, numRows: 0 });
    runQueryMock.mockResolvedValue({ data: [], fields: [], numRows: 0 });
    getAllIndividualsMock.mockResolvedValue([]);
  });

  afterEach(() => {
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("stages the rows under a prefixed table name, never the concept's bare id", async () => {
    await generateIndividuals(makeConcept());

    const createSql = _getRunSqlStatements()[0]!;
    expect(createSql).toContain(`CREATE TABLE "${STAGING_TABLE}"`);
    // The bare id still appears as the `concept_id` *literal* every staged row
    // carries, so the assertion has to be about the quoted identifier rather
    // than about the id appearing at all.
    expect(createSql).not.toContain(`"${CONCEPT_ID}"`);
  });

  it("names a table that does not read back as a relation reference", async () => {
    expect(RelationRef.fromTableName(STAGING_TABLE)).toBeUndefined();
    expect(RelationRef.fromTableName(CONCEPT_ID)).toEqual({
      kind: "dataset",
      id: CONCEPT_ID,
    });
  });

  it("pages over the staging table rather than the concept id", async () => {
    await generateIndividuals(makeConcept());

    expect(forEachQueryPageMock).toHaveBeenCalledTimes(1);
    expect(forEachQueryPageMock.mock.calls[0]![0]).toMatchObject({
      query: { tableName: STAGING_TABLE, castTimestampsToISO: true },
    });
  });

  it("drops the staging table when it finishes", async () => {
    await generateIndividuals(makeConcept());

    const statements = _getRunSqlStatements();
    expect(statements).toHaveLength(2);
    expect(statements[1]).toBe(`DROP TABLE IF EXISTS "${STAGING_TABLE}";`);
  });

  it("drops the staging table even when the upsert fails", async () => {
    forEachQueryPageMock.mockRejectedValue(new Error("upsert exploded"));

    await expect(generateIndividuals(makeConcept())).rejects.toThrow(
      "upsert exploded",
    );

    const statements = _getRunSqlStatements();
    expect(statements).toHaveLength(2);
    expect(statements[1]).toBe(`DROP TABLE IF EXISTS "${STAGING_TABLE}";`);
  });

  // The staging statement is CREATE TABLE AS SELECT, which the read-only
  // analyzer entry point refuses. The session has to load the datasets that
  // SELECT reads, or Generate Individuals fails before DuckDB runs.
  it("emits staging SQL whose contributing dataset the session can load", async () => {
    await generateIndividuals(makeConcept());

    const createSql = _getRunSqlStatements()[0]!;
    expect(DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(createSql)).toEqual([
      DATASET_ID,
    ]);
  });

  it("builds an accent- and case-insensitive ordering for a text label under max", async () => {
    await generateIndividuals(makeConcept("max"));

    const createSql = _getRunSqlStatements()[0]!;
    expect(createSql).toContain(
      `arg_max(dataset."full_name", {'k': lower(strip_accents(CAST(dataset."full_name" AS VARCHAR))), 'v': dataset."full_name"})`,
    );
  });

  it("picks a non-text label under max with a plain MAX", async () => {
    getAllDatasetColumnsMock.mockResolvedValue([
      makeDatasetColumn(EXTERNAL_ID_COLUMN_ID, "person_id"),
      makeDatasetColumn(NAME_COLUMN_ID, "full_name", "bigint"),
    ]);

    await generateIndividuals(makeConcept("max"));

    const createSql = _getRunSqlStatements()[0]!;
    expect(createSql).toContain('MAX(dataset."full_name")');
    expect(createSql).not.toContain("strip_accents");
  });
});
