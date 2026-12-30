import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONCEPT_ID,
  CONCEPT_PLAN,
  createConceptQetlClient,
  DATASET_ID,
  datasetGetAllMock,
  loadCsvMock,
  loadParquetMock,
  resetConceptMediatorMocks,
  runRawQueryMock,
  VIRTUAL_DATASET_ID,
  VIRTUAL_DATASET_SQL,
} from "./QueryMediator.concepts.fixtures";
import type { DatasetIdFilter } from "./QueryMediator.concepts.fixtures";
import type { QueryRelationCheck } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

beforeEach(() => {
  resetConceptMediatorMocks();
});

describe("query-scoped concept validation", () => {
  it("awaits validation of the resolved plan before loading its datasets", async () => {
    const plans = [CONCEPT_PLAN];
    const client = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return plans;
      },
    });
    const assertQueryRelations = vi.fn(
      async ({ conceptRelations: received }: Readonly<QueryRelationCheck>) => {
        expect(received).toBe(plans);
        await Promise.resolve();
        expect(loadParquetMock).not.toHaveBeenCalled();
        throw new Error("Contributor is limited");
      },
    );
    await expect(
      client.runQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        assertQueryRelations,
      }),
    ).rejects.toThrow("Contributor is limited");
    expect(assertQueryRelations).toHaveBeenCalledOnce();
    expect(loadParquetMock).not.toHaveBeenCalled();
    expect(loadCsvMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();

    await client.runQuery({ rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"` });
    expect(assertQueryRelations).toHaveBeenCalledOnce();
    expect(runRawQueryMock).toHaveBeenCalled();
  });

  it("rejects requested validation when the session cannot plan concepts", async () => {
    const client = await createConceptQetlClient({
      getQueryDependencies: async () => {
        return [];
      },
    });
    await expect(
      client.runQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        assertQueryRelations: vi.fn(),
      }),
    ).rejects.toThrow("cannot validate concept relations");
    expect(loadCsvMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("validates each nested virtual query with the enclosing query's assertion", async () => {
    const outerSql = `SELECT * FROM "${VIRTUAL_DATASET_ID}"`;
    datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilter) => {
      return filters?.where?.id?.in?.includes(VIRTUAL_DATASET_ID)
        ? [
            {
              id: VIRTUAL_DATASET_ID,
              name: "Virtual collection",
              sourceType: "virtual",
              workspaceId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
            },
          ]
        : [];
    });
    const client = await createConceptQetlClient({
      getQueryDependencies: async (rawSql) => {
        return rawSql === outerSql ? [VIRTUAL_DATASET_ID] : [DATASET_ID];
      },
      planConceptRelations: async ({ rawSql }) => {
        return rawSql === outerSql ? [] : [CONCEPT_PLAN];
      },
    });
    const assertQueryRelations = vi.fn(
      ({ conceptRelations: plans }: Readonly<QueryRelationCheck>) => {
        if (plans.length > 0) {
          throw new Error("Nested contributor is limited");
        }
      },
    );
    await expect(
      client.runQuery({ rawSql: outerSql, assertQueryRelations }),
    ).rejects.toThrow("Nested contributor is limited");
    expect(
      assertQueryRelations.mock.calls.map(([{ conceptRelations: plans }]) => {
        return plans;
      }),
    ).toEqual([[], [CONCEPT_PLAN]]);
    expect(
      assertQueryRelations.mock.calls.map(([check]) => {
        return {
          namedDatasetIds: check.namedDatasetIds,
          isNested: check.isNested,
          derivedDatasetId: check.derivedDatasetId,
        };
      }),
    ).toEqual([
      {
        namedDatasetIds: [VIRTUAL_DATASET_ID],
        isNested: false,
        derivedDatasetId: undefined,
      },
      {
        namedDatasetIds: [DATASET_ID],
        isNested: true,
        derivedDatasetId: VIRTUAL_DATASET_ID,
      },
    ]);
    expect(runRawQueryMock).not.toHaveBeenCalledWith(
      VIRTUAL_DATASET_SQL,
      expect.anything(),
    );
    expect(loadCsvMock).not.toHaveBeenCalled();
  });
});
