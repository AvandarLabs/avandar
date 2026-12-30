/**
 * The stateful mock bundle for the DataPageClient snapshot transition
 * tests, plus the client loaded once every mock is registered. Scenario
 * files reach the client through this module so the ordering holds.
 */
import { vi } from "vitest";
import "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionStubs";
import {
  applyTransitionFieldsToState,
  DATA_PAGE,
  SNAPSHOT_REVISION,
} from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { VisibilityState } from "@/clients/dataPages/DataPageClient/__tests__/dataPageTransitionConstants";
import type { SavedPublishSettings } from "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

type MockClientConfig = {
  clientLogger: {
    appendName: () => { log: () => void; warn: () => void };
  };
  dbClient: { from: typeof dbFromMock };
  parsers: {
    fromDBReadToModelRead: (dataPage: DataPage.T) => DataPage.T;
    fromModelUpdateToDBUpdate: (
      dataPage: Partial<DataPage.T>,
    ) => Partial<DataPage.T>;
  };
};

const { createThrowOnErrorMock } = vi.hoisted(() => {
  return {
    createThrowOnErrorMock: (visibilityState: VisibilityState) => {
      return vi.fn<() => Promise<{ data: DataPage.T[] }>>(async () => {
        if (visibilityState.pending !== undefined) {
          visibilityState.current = visibilityState.pending;
          visibilityState.pending = undefined;
        }
        if (visibilityState.shouldUpdateSnapshotRevision) {
          visibilityState.snapshotRevision =
            visibilityState.pendingSnapshotRevision;
          visibilityState.pendingSnapshotRevision = undefined;
          visibilityState.shouldUpdateSnapshotRevision = false;
        }
        visibilityState.updatedAt = "2026-08-14T00:00:01.000Z";
        return {
          data: [
            {
              ...DATA_PAGE,
              visibility: visibilityState.current,
              snapshotRevision: visibilityState.snapshotRevision,
              snapshotTransitionKind: visibilityState.snapshotTransitionKind,
              snapshotTransitionPriorRevision:
                visibilityState.snapshotTransitionPriorRevision,
              snapshotTransitionPriorVisibility:
                visibilityState.snapshotTransitionPriorVisibility,
              snapshotTransitionRevision:
                visibilityState.snapshotTransitionRevision,
              snapshotTransitionTargetVisibility:
                visibilityState.snapshotTransitionTargetVisibility,
              updatedAt: visibilityState.updatedAt,
            },
          ],
        };
      });
    },
  };
});

const { createUpdateMock } = vi.hoisted(() => {
  return {
    createUpdateMock: (
      options: Readonly<{
        operationHistory: string[];
        queryBuilder: Record<string, unknown>;
        visibilityState: VisibilityState;
      }>,
    ) => {
      const { operationHistory, queryBuilder, visibilityState } = options;
      return vi.fn((updateModel: Record<string, unknown>) => {
        operationHistory.push(`update:${String(updateModel.visibility)}`);
        const isVisibility = ["draft", "public", "workspace"].includes(
          String(updateModel.visibility),
        );
        if (isVisibility) {
          visibilityState.pending =
            updateModel.visibility as DataPage.Visibility;
        }
        if ("snapshotRevision" in updateModel) {
          visibilityState.shouldUpdateSnapshotRevision = true;
          visibilityState.pendingSnapshotRevision =
            typeof updateModel.snapshotRevision === "string"
              ? updateModel.snapshotRevision
              : undefined;
        }
        if ("snapshotTransitionKind" in updateModel) {
          applyTransitionFieldsToState({ visibilityState, updateModel });
        }
        return queryBuilder;
      });
    },
  };
});

const { createDeleteChainMocks } = vi.hoisted(() => {
  return {
    createDeleteChainMocks: () => {
      const dbDeleteThrowOnErrorMock = vi.fn();
      const dbDeleteSingleMock = vi.fn(() => {
        return { throwOnError: dbDeleteThrowOnErrorMock };
      });
      const dbDeleteSelectMock = vi.fn(() => {
        return { single: dbDeleteSingleMock };
      });
      const dbDeleteEqMock = vi.fn(() => {
        return { select: dbDeleteSelectMock };
      });
      const dbDeleteMock = vi.fn(() => {
        return { eq: dbDeleteEqMock };
      });
      return {
        dbDeleteEqMock,
        dbDeleteMock,
        dbDeleteSelectMock,
        dbDeleteSingleMock,
        dbDeleteThrowOnErrorMock,
      };
    },
  };
});

const { createDbMocks } = vi.hoisted(() => {
  return {
    createDbMocks: (
      operationHistory: string[],
      visibilityState: VisibilityState,
    ) => {
      const dbThrowOnErrorMock = createThrowOnErrorMock(visibilityState);
      const dbSelectMock = vi.fn(() => {
        return { throwOnError: dbThrowOnErrorMock };
      });
      const deleteChain = createDeleteChainMocks();
      const queryBuilder = { eq: vi.fn(), is: vi.fn(), select: dbSelectMock };
      queryBuilder.eq.mockReturnValue(queryBuilder);
      queryBuilder.is.mockReturnValue(queryBuilder);
      const dbUpdateMock = createUpdateMock({
        operationHistory,
        queryBuilder,
        visibilityState,
      });
      return {
        ...deleteChain,
        dbFromMock: vi.fn(() => {
          return { delete: deleteChain.dbDeleteMock, update: dbUpdateMock };
        }),
        dbEqMock: queryBuilder.eq,
        dbIsMock: queryBuilder.is,
        dbSelectMock,
        dbThrowOnErrorMock,
        dbUpdateMock,
      };
    },
  };
});

/** API post mock available to data page client tests. */
const publishSettingsMocks = vi.hoisted(() => {
  return {
    getPublishSettingsMock: vi.fn(),
    savePublishSettingsMock: vi.fn(),
    persistedSettingsState: {
      current: {
        settings: { version: 1, slices: {} },
        updatedAt: undefined,
      } as SavedPublishSettings,
    },
    loadPublishMapsMock:
      vi.fn<
        (options: {
          dataPage: DataPage.T;
          visibility: "public" | "workspace";
        }) => Promise<PublishMap[]>
      >(),
  };
});

const transitionMocks = vi.hoisted(() => {
  const operationHistory: string[] = [];
  const visibilityState = {
    current: "draft",
    isDataPageDeleted: false,
    shouldUpdateSnapshotRevision: false,
    updatedAt: "2026-08-14T00:00:00.000Z",
  } as VisibilityState;
  return {
    ...createDbMocks(operationHistory, visibilityState),
    apiPostMock: vi.fn(),
    bulkDeleteDataPagesMock: vi.fn(),
    deleteDataPageMock: vi.fn(),
    deleteSnapshotsMock: vi.fn(),
    deleteSnapshotGenerationMock: vi.fn(),
    downloadDatasetMock: vi.fn(),
    getDataPageByIdMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getDatasetColumnsMock: vi.fn(),
    ...publishSettingsMocks,
    operationLog: operationHistory,
    persistedVisibilityState: visibilityState,
    prepareMapSnapshotsMock: vi.fn(async (): Promise<MapSnapshot[]> => {
      return [];
    }),
    reconcileSnapshotsMock: vi.fn(),
    uploadDatasetMock: vi.fn(),
    uploadMapSnapshotsMock: vi.fn(async (): Promise<void> => {
      return undefined;
    }),
    useBulkDeleteDataPagesMock: vi.fn(),
    useDeleteDataPageMock: vi.fn(),
    uuidMock: vi.fn(() => {
      return SNAPSHOT_REVISION;
    }),
  };
});

/** Transport doubles available to data page transition tests. */
export const {
  apiPostMock,
  bulkDeleteDataPagesMock,
  dbDeleteEqMock,
  dbDeleteMock,
  dbDeleteSelectMock,
  dbDeleteSingleMock,
  dbDeleteThrowOnErrorMock,
  dbFromMock,
  dbEqMock,
  dbIsMock,
  dbSelectMock,
  dbThrowOnErrorMock,
  dbUpdateMock,
  deleteDataPageMock,
  deleteSnapshotsMock,
  deleteSnapshotGenerationMock,
  downloadDatasetMock,
  getDataPageByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  getPublishSettingsMock,
  savePublishSettingsMock,
  persistedSettingsState,
  loadPublishMapsMock,
  operationLog,
  persistedVisibilityState,
  prepareMapSnapshotsMock,
  reconcileSnapshotsMock,
  uploadDatasetMock,
  uploadMapSnapshotsMock,
  useBulkDeleteDataPagesMock,
  useDeleteDataPageMock,
  uuidMock,
} = transitionMocks;

vi.mock("$/lib/uuid", () => {
  return { uuid: uuidMock };
});

vi.mock("$/RdbCrudClient/createRdbCrudClient", () => {
  return {
    createRdbCrudClient: (clientSpec: {
      mutations?: (config: MockClientConfig) => Record<string, unknown>;
    }) => {
      if (!clientSpec.mutations) {
        return {};
      }
      const mutations = clientSpec.mutations({
        clientLogger: {
          appendName: () => {
            return {
              log: () => {
                return undefined;
              },
              warn: () => {
                return undefined;
              },
            };
          },
        },
        dbClient: { from: dbFromMock },
        parsers: {
          fromDBReadToModelRead: (dataPage) => {
            return dataPage;
          },
          fromModelUpdateToDBUpdate: (dataPage) => {
            return dataPage;
          },
        },
      });
      // The real CRUD client exposes the whole delete surface. The stand-in
      // has to expose it too, otherwise the API-surface guards below would
      // pass on absence rather than on production's `omit` list.
      return {
        ...mutations,
        bulkDelete: bulkDeleteDataPagesMock,
        delete: deleteDataPageMock,
        getById: getDataPageByIdMock,
        useBulkDelete: useBulkDeleteDataPagesMock,
        useDelete: useDeleteDataPageMock,
      };
    },
  };
});

vi.mock("@/utils/createUsableServiceClient", () => {
  return {
    createUsableServiceClient: <Client>(client: Client): Client => {
      return client;
    },
  };
});

vi.mock(
  "@/clients/dataPages/PublishSettingsClient/PublishSettingsClient",
  () => {
    return {
      PublishSettingsClient: {
        getPublishSettings: getPublishSettingsMock,
        savePublishSettings: savePublishSettingsMock,
      },
    };
  },
);

vi.mock(
  "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapReadHelpers",
  () => {
    return {
      loadPublishDatasetInputs: async (
        options: Parameters<typeof loadPublishMapsMock>[0],
      ) => {
        return {
          maps: await loadPublishMapsMock(options),
          derivedDatasets: [],
          datasets: [],
          datasetColumns: [],
          inputsByMapId: new Map(),
        };
      },
    };
  },
);

vi.mock("@/clients/APIClient", () => {
  return { APIClient: { post: apiPostMock } };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: getDatasetsMock } };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getDatasetColumnsMock } };
});

vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: { downloadDataset: downloadDatasetMock },
    };
  },
);

vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: {
        deleteDatasetsForDataPage: deleteSnapshotsMock,
        deleteSnapshotGeneration: deleteSnapshotGenerationMock,
        reconcileDatasetsForDataPage: reconcileSnapshotsMock,
        uploadDataset: uploadDatasetMock,
      },
    };
  },
);

vi.mock(
  "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapSnapshots",
  () => {
    return {
      prepareMapSnapshots: prepareMapSnapshotsMock,
      uploadMapSnapshots: uploadMapSnapshotsMock,
    };
  },
);

/** Data page client available to data page client tests. */
export const { DataPageClient } =
  await import("@/clients/dataPages/DataPageClient/DataPageClient");
