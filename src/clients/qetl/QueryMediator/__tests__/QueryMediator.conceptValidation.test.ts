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
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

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
    const assertConceptRelations = vi.fn(
      async (received: readonly ConceptRelationPlan[]) => {
        expect(received).toBe(plans);
        await Promise.resolve();
        expect(loadParquetMock).not.toHaveBeenCalled();
        throw new Error("Contributor is limited");
      },
    );
    await expect(
      client.runQuery({
        rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
        assertConceptRelations,
      }),
    ).rejects.toThrow("Contributor is limited");
    expect(assertConceptRelations).toHaveBeenCalledOnce();
    expect(loadParquetMock).not.toHaveBeenCalled();
    expect(loadCsvMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();

    await client.runQuery({ rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"` });
    expect(assertConceptRelations).toHaveBeenCalledOnce();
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
        assertConceptRelations: vi.fn(),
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
    const assertConceptRelations = vi.fn(
      (plans: readonly ConceptRelationPlan[]) => {
        if (plans.length > 0) {
          throw new Error("Nested contributor is limited");
        }
      },
    );
    await expect(
      client.runQuery({ rawSql: outerSql, assertConceptRelations }),
    ).rejects.toThrow("Nested contributor is limited");
    expect(
      assertConceptRelations.mock.calls.map(([plans]) => {
        return plans;
      }),
    ).toEqual([[], [CONCEPT_PLAN]]);
    expect(runRawQueryMock).not.toHaveBeenCalledWith(
      VIRTUAL_DATASET_SQL,
      expect.anything(),
    );
    expect(loadCsvMock).not.toHaveBeenCalled();
  });
});
