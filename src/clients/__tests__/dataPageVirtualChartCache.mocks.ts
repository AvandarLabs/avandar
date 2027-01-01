/** Module mocks for virtual chart cache publication integration tests. */
import { vi } from "vitest";
import { resetVirtualChartCacheMocks as resetMocks } from "./resetVirtualChartCacheMocks";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DataPageMutationContext } from "@/clients/dataPages/DataPageClient/DataPageClient.types";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

const mocks = vi.hoisted(() => {
  return {
    online: true,
    datasets: vi.fn(),
    columns: vi.fn(),
    dictionaryBindings: vi.fn(),
    dictionaryCodeLists: vi.fn(),
    virtualDatasets: vi.fn(),
    virtualDataset: vi.fn(),
    attributes: vi.fn(),
    mappings: vi.fn(),
    resolvedMappings: vi.fn(),
    concepts: vi.fn(),
    individuals: vi.fn(),
    statuses: vi.fn(),
    session: vi.fn(),
    workspaces: vi.fn(),
    map: vi.fn(),
    query: vi.fn(),
    loadParquet: vi.fn(),
    loadCsv: vi.fn(),
    dropTableViewAndFile: vi.fn(),
    tables: vi.fn(),
    claim: vi.fn(),
    commit: vi.fn(),
    abort: vi.fn(),
    notify: vi.fn(),
    uploadDataset:
      vi.fn<
        (options: { datasetId: Dataset.Id; parquetBlob: Blob }) => Promise<void>
      >(),
    uploadMap: vi.fn<(options: { snapshot: MapSnapshot }) => Promise<void>>(),
    save: vi.fn<DataPageMutationContext["savePublishSettings"]>(),
  };
});

/** Shared Vitest mocks for virtual chart cache publication tests. */
export const virtualChartCacheMocks = mocks;

// Node has no `navigator.onLine`, so it would count as offline.
vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline: () => {
      return virtualChartCacheMocks.online;
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: virtualChartCacheMocks.session,
      onAuthStateChange: () => {
        return { unsubscribe: () => {} };
      },
    },
  };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: {
      withCache: () => {
        return {
          withFetchQuery: () => {
            return {
              getWorkspacesOfCurrentUser: virtualChartCacheMocks.workspaces,
            };
          },
        };
      },
    },
  };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});
vi.mock("@lingui/core/macro", () => {
  return {
    msg: (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (
        strings[0] ===
        "Some datasets are not synced online yet or failed to publish. "
      ) {
        return {
          id: "Some datasets are not synced online yet or failed to publish. {errorMessage}",
          values: { errorMessage: values[0] },
        };
      }
      return strings.reduce((acc, part, index) => {
        return `${acc}${part}${String(values[index] ?? "")}`;
      }, "");
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: virtualChartCacheMocks.notify };
});
vi.mock(
  "@/clients/datasets/DatasetClient/DatasetClient",
  async (importOriginal) => {
    const { DatasetClient: client } =
      await importOriginal<
        typeof import("@/clients/datasets/DatasetClient/DatasetClient")
      >();
    const { withQueryHooks } = await import("@avandar/query-hooks");
    return {
      DatasetClient: withQueryHooks(
        { ...client, getAll: virtualChartCacheMocks.datasets },
        { queryFns: ["getAll"] },
      ),
    };
  },
);
vi.mock("@/clients/datasets/DatasetColumnClient", async (importOriginal) => {
  const { DatasetColumnClient: client } =
    await importOriginal<
      typeof import("@/clients/datasets/DatasetColumnClient")
    >();
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetColumnClient: withQueryHooks(
      { ...client, getAll: virtualChartCacheMocks.columns },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock(
  "@/clients/datasets/source-datasets/VirtualDatasetClient",
  async (importOriginal) => {
    const { VirtualDatasetClient: client } =
      await importOriginal<
        typeof import("@/clients/datasets/source-datasets/VirtualDatasetClient")
      >();
    const { withQueryHooks } = await import("@avandar/query-hooks");
    return {
      VirtualDatasetClient: withQueryHooks(
        {
          ...client,
          getAll: virtualChartCacheMocks.virtualDatasets,
          getOne: virtualChartCacheMocks.virtualDataset,
        },
        { queryFns: ["getAll", "getOne"] },
      ),
    };
  },
);
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: virtualChartCacheMocks.datasets };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/crosswalks/CrosswalkDatasetClient", () => {
  return {
    CrosswalkDatasetClient: {
      getAll: async () => {
        return [];
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptClient", async (importOriginal) => {
  const { ConceptClient: client } =
    await importOriginal<typeof import("@/clients/ontology/ConceptClient")>();
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    ConceptClient: withQueryHooks(
      { ...client, getAll: virtualChartCacheMocks.concepts },
      { queryFns: ["getAll"] },
    ),
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      getAll: virtualChartCacheMocks.attributes,
      getAllAttributeMappings: virtualChartCacheMocks.resolvedMappings,
    },
  };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return {
    DatasetColumnMappingClient: { getAll: virtualChartCacheMocks.mappings },
  };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return { IndividualClient: { getAll: virtualChartCacheMocks.individuals } };
});
vi.mock("@/clients/ontology/ConceptStatusClient", () => {
  return { ConceptStatusClient: { getAll: virtualChartCacheMocks.statuses } };
});
vi.mock(
  "@/clients/dataDictionaries/DictionaryBindingClient",
  async (importOriginal) => {
    const { DictionaryBindingClient: client } =
      await importOriginal<
        typeof import("@/clients/dataDictionaries/DictionaryBindingClient")
      >();
    const { withQueryHooks } = await import("@avandar/query-hooks");
    return {
      DictionaryBindingClient: withQueryHooks(
        { ...client, getAll: virtualChartCacheMocks.dictionaryBindings },
        { queryFns: ["getAll"] },
      ),
    };
  },
);
vi.mock(
  "@/clients/dataDictionaries/DataDictionaryCodeListClient",
  async (importOriginal) => {
    const { DataDictionaryCodeListClient: client } =
      await importOriginal<
        typeof import("@/clients/dataDictionaries/DataDictionaryCodeListClient")
      >();
    const { withQueryHooks } = await import("@avandar/query-hooks");
    return {
      DataDictionaryCodeListClient: withQueryHooks(
        { ...client, getAll: virtualChartCacheMocks.dictionaryCodeLists },
        { queryFns: ["getAll"] },
      ),
    };
  },
);
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      getById: virtualChartCacheMocks.map,
      getJitterSalt: async () => {
        return "map-salt";
      },
    },
  };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: async () => {
        return true;
      },
      runRawQuery: virtualChartCacheMocks.query,
      loadParquet: virtualChartCacheMocks.loadParquet,
      loadCsv: virtualChartCacheMocks.loadCsv,
      dropTableViewAndFile: virtualChartCacheMocks.dropTableViewAndFile,
      projectParquetBlob: async ({ parquetBlob }: { parquetBlob: Blob }) => {
        return parquetBlob;
      },
      getTableOrViewNames: virtualChartCacheMocks.tables,
    },
  };
});
vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: {
        uploadDataset: virtualChartCacheMocks.uploadDataset,
        reconcileDatasetsForDataPage: async () => {},
      },
    };
  },
);
vi.mock(
  "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient",
  () => {
    return {
      PublicMapSnapshotStorageClient: {
        uploadMapSnapshot: virtualChartCacheMocks.uploadMap,
      },
    };
  },
);
vi.mock(
  "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageSnapshotTransitions",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageSnapshotTransitions")
      >()),
      createTransitionClaim: virtualChartCacheMocks.claim,
      updateDataPageModelIfUnchanged: virtualChartCacheMocks.commit,
      abortPublishTransition: virtualChartCacheMocks.abort,
    };
  },
);

/** Resets mock responses for one virtual chart publication fixture. */
export function resetVirtualChartCacheMocks(
  options: Omit<Parameters<typeof resetMocks>[0], "chartMocks">,
): void {
  resetMocks({ ...options, chartMocks: virtualChartCacheMocks });
}
