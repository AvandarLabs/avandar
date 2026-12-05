/**
 * Tests the mediator's concept-relation wiring: expansion, leasing and order.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  callLog,
  CONCEPT_ID,
  CONCEPT_PLAN,
  createConceptQetlClient,
  DATASET_ID,
  datasetGetAllMock,
  loadCsvMock,
  loadParquetMock,
  resetConceptMediatorMocks,
  runRawQueryMock,
  SPINE_TABLE,
  VIRTUAL_DATASET_ID,
  VIRTUAL_DATASET_SQL,
} from "@/clients/qetl/QueryMediator/__tests__/QueryMediator.concepts.fixtures";
import type { DatasetIdFilter } from "@/clients/qetl/QueryMediator/__tests__/QueryMediator.concepts.fixtures";

beforeEach(() => {
  resetConceptMediatorMocks();
});

describe("QueryMediator concept relations", () => {
  // Expansion. The concept's SQL names no dataset, so without expanding the
  // concept to its contributors nothing loads the dataset its view reads.
  it("loads a dataset the SQL never names but the concept reads", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return [CONCEPT_PLAN];
      },
    });

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableName: DATASET_ID }),
    );
  });

  // Order. A view is bound when it is defined, so both the contributing dataset
  // and the spine must exist first. The final query runs last.
  it("loads datasets, then the spine, then the view, then the query", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return [CONCEPT_PLAN];
      },
    });

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    expect(callLog).toEqual(["loadParquet", "loadCsv", "createView", "query"]);
  });

  // Leasing. `loadCsv` coordinates on the table name it is handed, so a lease
  // covering only the contributing datasets is refused as insufficient.
  it("takes a lease covering the spine table, not only the datasets", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return [CONCEPT_PLAN];
      },
    });

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    const lease = loadCsvMock.mock.calls[0]?.[0]?.datasetDuckDbLease as
      | { datasetIds: Set<string> }
      | undefined;
    expect(lease?.datasetIds.has(SPINE_TABLE)).toBe(true);
    expect(lease?.datasetIds.has(DATASET_ID)).toBe(true);
  });

  it("marks the view definition as trusted internal SQL", async () => {
    const { TRUSTED_INTERNAL_SQL } =
      await import("@/clients/DuckDbClient/duckDbClientOperations");
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return [CONCEPT_PLAN];
      },
    });

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    const viewCall = runRawQueryMock.mock.calls.find((call) => {
      return (call[0] as string).startsWith("CREATE OR REPLACE VIEW");
    });
    expect(viewCall?.[1]?.[TRUSTED_INTERNAL_SQL]).toBe(true);
  });

  it("leaves a dataset-only session untouched when no planner is supplied", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
    });

    await qetlClient.runQuery({ rawSql: `SELECT * FROM "${DATASET_ID}"` });

    expect(callLog).toEqual(["loadParquet", "query"]);
    expect(loadCsvMock).not.toHaveBeenCalled();
  });

  it("hands the caller's spine restrictions to the concept planner", async () => {
    const planConceptRelations = vi.fn(async () => {
      return [CONCEPT_PLAN];
    });
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations,
    });
    const conceptSpineRestrictions = [
      { conceptId: CONCEPT_ID, externalIds: ["p1"] },
    ];

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      conceptSpineRestrictions,
    });

    expect(planConceptRelations).toHaveBeenCalledWith({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      conceptSpineRestrictions,
    });
  });

  it("refuses spine restrictions in a session that cannot plan concepts", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
    });

    await expect(
      qetlClient.runQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        conceptSpineRestrictions: [
          { conceptId: CONCEPT_ID, externalIds: ["p1"] },
        ],
      }),
    ).rejects.toThrow(/cannot restrict a concept's records/);
    expect(loadParquetMock).not.toHaveBeenCalled();
  });

  it("hands the planner an empty restriction list when the caller passes none", async () => {
    const planConceptRelations = vi.fn(async () => {
      return [CONCEPT_PLAN];
    });
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations,
    });

    await qetlClient.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });

    expect(planConceptRelations).toHaveBeenCalledWith({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
      conceptSpineRestrictions: [],
    });
  });

  it("answers an empty restriction list in a session that cannot plan concepts", async () => {
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
    });

    await expect(
      qetlClient.runQuery({
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
        conceptSpineRestrictions: [],
      }),
    ).resolves.toEqual({ data: [] });
    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableName: DATASET_ID }),
    );
  });

  it("keeps the caller's spine restrictions out of a nested virtual-dataset query", async () => {
    const outerSql =
      `SELECT * FROM "concept_${CONCEPT_ID}" ` +
      `JOIN "${VIRTUAL_DATASET_ID}" USING (person_id)`;
    datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilter) => {
      const requestedIds = filters?.where?.id?.in ?? [];
      return requestedIds.includes(VIRTUAL_DATASET_ID)
        ? [
            {
              id: VIRTUAL_DATASET_ID,
              name: "virtual people",
              sourceType: "virtual",
              workspaceId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
            },
          ]
        : [];
    });
    const planConceptRelations = vi.fn(
      async ({ rawSql }: { rawSql: string }) => {
        return rawSql === outerSql ? [CONCEPT_PLAN] : [];
      },
    );
    const qetlClient = await createConceptQetlClient({
      getQueryDependencies: async (rawSql) => {
        return rawSql === outerSql ? [VIRTUAL_DATASET_ID] : [DATASET_ID];
      },
      planConceptRelations,
    });
    const conceptSpineRestrictions = [
      { conceptId: CONCEPT_ID, externalIds: ["p1"] },
    ];

    await qetlClient.runQuery({ rawSql: outerSql, conceptSpineRestrictions });

    expect(planConceptRelations).toHaveBeenCalledWith({
      rawSql: outerSql,
      conceptSpineRestrictions,
    });
    expect(planConceptRelations).toHaveBeenCalledWith({
      rawSql: VIRTUAL_DATASET_SQL,
      conceptSpineRestrictions: [],
    });
  });
});
