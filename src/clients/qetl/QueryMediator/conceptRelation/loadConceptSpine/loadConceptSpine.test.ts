import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadCsvIntoDuckDb } from "@/clients/DuckDbClient/duckDbCsvLoad";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";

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
  afterEach(() => {
    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(SPINE_TABLE);
  });

  it.each([
    "registration",
    "interrupted registration",
    "sniff",
    "copy",
    "reload",
    "CSV close",
    "control",
  ] as const)("guards nonempty reader spine reads after %s", async (pause) => {
    const { loadConceptSpine } =
      await import("@/clients/qetl/QueryMediator/conceptRelation/loadConceptSpine/loadConceptSpine");
    const controller = new AbortController();
    const release = Promise.withResolvers<void>();
    const reached = vi.fn(() => {
      return release.promise;
    });
    const db = {
      registerFileHandle: vi.fn(),
      registerFileText: vi.fn(async () => {
        if (pause === "registration" || pause === "interrupted registration") {
          await reached();
          if (pause === "interrupted registration") {
            throw new Error("File registration interrupted");
          }
        }
      }),
      dropFile: vi.fn(),
      copyFileToBuffer: vi.fn().mockResolvedValue(new Uint8Array()),
    };
    const runRawQuery = vi.fn(
      async (sql: string, _options: { signal?: AbortSignal }) => {
        if (
          (pause === "sniff" && sql.includes("sniff_csv")) ||
          (pause === "copy" && sql.startsWith("COPY"))
        ) {
          await reached();
        }
        if (sql.startsWith("DESCRIBE")) {
          return {
            data: [{ column_name: "external_id", column_type: "VARCHAR" }],
          };
        }
        return { data: sql.includes("count(*)") ? [{ c: 1n, count: 1n }] : [] };
      },
    );
    const csvConnection = {};
    const client: DuckDbClientOperations =
      createPartialDoubleForTest<DuckDbClientOperations>({
        connect: vi
          .fn()
          .mockResolvedValueOnce(csvConnection)
          .mockResolvedValue({ query: vi.fn() }),
        closeConnection: vi.fn(async (connection: unknown) => {
          if (pause === "CSV close" && connection === csvConnection) {
            await reached();
          }
        }),
        dropTableViewAndFile: vi.fn(),
        getDb: async () => {
          return db;
        },
        logger: { log: vi.fn() },
        runRawQuery,
        loadParquet: vi.fn(async (options: DuckDbLoadParquetOptions) => {
          const result = await loadParquetIntoDuckDb({
            ...options,
            client,
            datasetDuckDbLease: LEASE,
          });
          if (pause === "reload") {
            await reached();
          }
          return result;
        }),
      });
    loadCsvMock.mockImplementationOnce((options: DuckDbLoadCsvOptions) => {
      return loadCsvIntoDuckDb({
        ...options,
        client,
        datasetDuckDbLease: LEASE,
      });
    });
    const loading = loadConceptSpine({
      ref: CONCEPT_REF,
      spineRows: [{ externalId: "p1", statusName: "Active" }],
      datasetDuckDbLease: LEASE,
      signal: controller.signal,
    });
    if (pause === "control") {
      await expect(loading).resolves.toBe(SPINE_TABLE);
      expect(
        runRawQuery.mock.calls.some(([sql]) => {
          return sql.startsWith("COPY");
        }),
      ).toBe(true);
      expect(
        runRawQuery.mock.calls.every(([, options]) => {
          return options.signal === controller.signal;
        }),
      ).toBe(true);
      expect(client.loadParquet).toHaveBeenCalledWith(
        expect.objectContaining({ signal: controller.signal }),
      );
      await expect(loadCsvMock.mock.results[0]!.value).resolves.toMatchObject({
        numRows: 1,
        columns: [{ column_name: "external_id", column_type: "VARCHAR" }],
      });
      const statements = runRawQuery.mock.calls.map(([sql]) => {
        return sql;
      });
      expect(
        statements.filter((sql) => {
          return sql.startsWith("DESCRIBE");
        }),
      ).toHaveLength(1);
      expect(
        statements.filter((sql) => {
          return sql.startsWith("SELECT count(*) as count");
        }),
      ).toHaveLength(1);
      expect(() => {
        return DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
          SPINE_TABLE,
        ]);
      }).not.toThrow();
      return;
    }

    await vi.waitFor(() => {
      expect(reached).toHaveBeenCalled();
    });
    const calls = runRawQuery.mock.calls.length;
    controller.abort();
    release.resolve();
    const [result] = await Promise.allSettled([loading]);
    expect(runRawQuery).toHaveBeenCalledTimes(calls);
    expect(result).toMatchObject({
      status: "rejected",
      reason: { name: "AbortError" },
    });
    expect(db.dropFile).toHaveBeenCalledWith(`${SPINE_TABLE}__loadCsv_src`);
    if (pause === "reload" || pause === "CSV close") {
      expect(client.closeConnection).toHaveBeenCalledTimes(2);
      expect(client.dropTableViewAndFile).toHaveBeenCalledTimes(3);
      expect(client.dropTableViewAndFile).toHaveBeenLastCalledWith({
        tableOrViewName: SPINE_TABLE,
        datasetDuckDbLease: LEASE,
      });
      expect(() => {
        return DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
          SPINE_TABLE,
        ]);
      }).toThrow("invalid table");
    } else {
      expect(client.closeConnection).toHaveBeenCalledOnce();
      expect(db.copyFileToBuffer).not.toHaveBeenCalled();
      expect(client.loadParquet).not.toHaveBeenCalled();
    }
  });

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
      { datasetDuckDbLease: LEASE },
    );
  });

  // The DDL has to survive the analyzer every raw query passes through, which
  // rejects anything it cannot fully account for. A hand-checked SQL string
  // proves nothing about that; the real analyzer does.
  it("emits DDL the SQL analyzer accepts and reads as naming no dataset", async () => {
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

    expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(emittedSql)).toEqual({
      kind: "mutating",
      readDatasetIds: [],
      mutatedDatasetIds: [],
    });
  });
});
