/** Shared mocks and helpers for `QueryMediator.concepts.test.ts`. */

import { vi } from "vitest";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Dataset ID available to query mediator tests. */
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
/** Virtual dataset ID available to query mediator tests. */
export const VIRTUAL_DATASET_ID =
  "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
/** Virtual dataset SQL available to query mediator tests. */
export const VIRTUAL_DATASET_SQL = `SELECT * FROM "${DATASET_ID}"`;
/** Concept ID available to query mediator tests. */
export const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
/** Spine table available to query mediator tests. */
export const SPINE_TABLE = `concept_${CONCEPT_ID}__individuals`;
/** Principal key available to query mediator tests. */
export const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";

/** The shape `getRelationSources` filters datasets with. */
export type DatasetIdFilter = {
  where?: { id?: { in?: readonly Dataset.Id[] } };
};

/** Call log available to query mediator tests. */
const {
  callLog,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadCsvMock,
  loadParquetMock,
  localDatasetGetByIdMock,
  localDatasetGetAllMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
  virtualSourceDatasetGetAllMock,
} = vi.hoisted(() => {
  return {
    callLog: [] as string[],
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadCsvMock: vi.fn(),
    loadParquetMock: vi.fn(),
    localDatasetGetByIdMock: vi.fn(),
    localDatasetGetAllMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    sourceDatasetGetAllMock: vi.fn(),
    virtualSourceDatasetGetAllMock: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: vi.fn(),
      getTableOrViewNames: getTableOrViewNamesMock,
      loadCsv: loadCsvMock,
      loadParquet: loadParquetMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      getById: localDatasetGetByIdMock,
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: localDatasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: datasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: sourceDatasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: virtualSourceDatasetGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetColumnClient", "getAll"];
        },
      },
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: datasetColumnGetAllMock };
          },
          withFetchQuery: () => {
            return { getAll: datasetColumnGetAllMock };
          },
        };
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});

vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  async () => {
    return (
      await import("@/clients/qetl/QueryMediator/__tests__/noLocationSettingsClient")
    ).NO_LOCATION_SETTINGS_CLIENT_MODULE;
  },
);

vi.mock(
  "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient",
  async () => {
    return (
      await import("@/clients/qetl/QueryMediator/__tests__/noLocationSettingsClient")
    ).NO_FOUND_LOCATIONS_CLIENT_MODULE;
  },
);

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >();
    return {
      ...original,
      getVirtualRelationDefinitions: async () => {
        return {};
      },
    };
  },
);

/** One concept plan reading one dataset, with one individual. */
export const CONCEPT_PLAN: ConceptRelationPlan = {
  ref: { kind: "concept", id: CONCEPT_ID },
  contributingDatasetIds: [DATASET_ID],
  spineRows: [{ externalId: "p1", statusName: "Active" }],
  attributeColumns: [
    {
      kind: "dataset_column",
      attributeId: "attr-age" as ConceptAttribute.Id,
      attributeName: "age",
      selectColumnName: "age_years",
      datasetId: DATASET_ID,
      columnDataType: "bigint",
      primaryKeyColumnName: "person_id",
      valuePickerRuleType: "first",
      valueShape: "single",
    },
  ],
};

/** Builds a test QueryMediator seeded with `DATASET_ID` in its cache. */
export async function createConceptQetlClient(
  options: Pick<
    QetlRunnerOptions,
    "getQueryDependencies" | "planConceptRelations"
  >,
): Promise<IQueryMediator> {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  const relationCache = createInMemoryRelationCache();
  void relationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: new Blob(["cached"]),
    staleAt: undefined,
  });
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: options.getQueryDependencies,
      planConceptRelations: options.planConceptRelations,
      relationCache,
      principalKey: PRINCIPAL_KEY,
    },
  });
}

/** Resets all concept-mediator mocks and clears the call order log. */
export function resetConceptMediatorMocks(): void {
  vi.clearAllMocks();
  callLog.length = 0;
  getTableOrViewNamesMock.mockResolvedValue([]);
  localDatasetGetAllMock.mockResolvedValue([]);
  localDatasetGetByIdMock.mockResolvedValue({
    parseStatus: "ready",
    parquetData: new Blob(["cached"]),
  });
  datasetColumnGetAllMock.mockResolvedValue([]);
  datasetGetAllMock.mockImplementation(async (filters?: DatasetIdFilter) => {
    const requestedIds = filters?.where?.id?.in ?? [];
    return requestedIds.includes(DATASET_ID)
      ? [
          {
            id: DATASET_ID,
            name: "people",
            sourceType: "csv_file",
            workspaceId: "eeeeeeee-5555-4555-8555-eeeeeeeeeeee",
          },
        ]
      : [];
  });
  sourceDatasetGetAllMock.mockResolvedValue([{ datasetId: DATASET_ID }]);
  virtualSourceDatasetGetAllMock.mockResolvedValue([
    { datasetId: VIRTUAL_DATASET_ID, rawSql: VIRTUAL_DATASET_SQL },
  ]);
  loadParquetMock.mockImplementation(async () => {
    callLog.push("loadParquet");
    return {};
  });
  loadCsvMock.mockImplementation(async () => {
    callLog.push("loadCsv");
    return {};
  });
  runRawQueryMock.mockImplementation(async (rawSql: string) => {
    callLog.push(
      rawSql.startsWith("CREATE OR REPLACE VIEW") ? "createView" : "query",
    );
    return { data: [] };
  });
}

export {
  callLog,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadCsvMock,
  loadParquetMock,
  localDatasetGetAllMock,
  localDatasetGetByIdMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
  virtualSourceDatasetGetAllMock,
};
