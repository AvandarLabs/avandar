/**
 * The stateful mock bundle for the DashboardClient snapshot transition
 * tests, plus the client loaded once every mock is registered. Scenario
 * files reach the client through this module so the ordering holds.
 */
import { vi } from "vitest";
import "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionStubs";
import {
  applyTransitionFieldsToState,
  DASHBOARD,
  SNAPSHOT_REVISION,
} from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import type { SavedPublishSettings } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient";
import type { PublishMap } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { VisibilityState } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

type MockClientConfig = {
  clientLogger: {
    appendName: () => { log: () => void; warn: () => void };
  };
  dbClient: { from: typeof dbFromMock };
  parsers: {
    fromDBReadToModelRead: (dashboard: Dashboard.T) => Dashboard.T;
    fromModelUpdateToDBUpdate: (
      dashboard: Partial<Dashboard.T>,
    ) => Partial<Dashboard.T>;
  };
};

const { createThrowOnErrorMock } = vi.hoisted(() => {
  return {
    createThrowOnErrorMock: (visibilityState: VisibilityState) => {
      return vi.fn<() => Promise<{ data: Dashboard.T[] }>>(async () => {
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
              ...DASHBOARD,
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
            updateModel.visibility as Dashboard.Visibility;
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

/** API post mock available to dashboard client tests. */
const {
  apiPostMock,
  bulkDeleteDashboardsMock,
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
  deleteDashboardMock,
  deleteSnapshotsMock,
  deleteSnapshotGenerationMock,
  downloadDatasetMock,
  getDashboardByIdMock,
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
  useBulkDeleteDashboardsMock,
  useDeleteDashboardMock,
  uuidMock,
} = vi.hoisted(() => {
  const operationHistory: string[] = [];
  const visibilityState: VisibilityState = {
    current: "draft",
    isDashboardDeleted: false,
    pending: undefined,
    snapshotRevision: undefined,
    pendingSnapshotRevision: undefined,
    shouldUpdateSnapshotRevision: false,
    snapshotTransitionKind: undefined,
    snapshotTransitionPriorRevision: undefined,
    snapshotTransitionPriorVisibility: undefined,
    snapshotTransitionRevision: undefined,
    snapshotTransitionTargetVisibility: undefined,
    updatedAt: "2026-08-14T00:00:00.000Z",
  };
  return {
    ...createDbMocks(operationHistory, visibilityState),
    apiPostMock: vi.fn(),
    bulkDeleteDashboardsMock: vi.fn(),
    deleteDashboardMock: vi.fn(),
    deleteSnapshotsMock: vi.fn(),
    deleteSnapshotGenerationMock: vi.fn(),
    downloadDatasetMock: vi.fn(),
    getDashboardByIdMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getDatasetColumnsMock: vi.fn(),
    getPublishSettingsMock: vi.fn(),
    savePublishSettingsMock: vi.fn(),
    persistedSettingsState: {
      current: { settings: { version: 1, slices: {} }, updatedAt: undefined } as SavedPublishSettings,
    },
    loadPublishMapsMock: vi.fn<(options: {
      dashboard: Dashboard.T;
      visibility: "public" | "workspace";
    }) => Promise<PublishMap[]>>(),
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
    useBulkDeleteDashboardsMock: vi.fn(),
    useDeleteDashboardMock: vi.fn(),
    uuidMock: vi.fn(() => {
      return SNAPSHOT_REVISION;
    }),
  };
});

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
          fromDBReadToModelRead: (dashboard) => {
            return dashboard;
          },
          fromModelUpdateToDBUpdate: (dashboard) => {
            return dashboard;
          },
        },
      });
      // The real CRUD client exposes the whole delete surface. The stand-in
      // has to expose it too, otherwise the API-surface guards below would
      // pass on absence rather than on production's `omit` list.
      return {
        ...mutations,
        bulkDelete: bulkDeleteDashboardsMock,
        delete: deleteDashboardMock,
        getById: getDashboardByIdMock,
        useBulkDelete: useBulkDeleteDashboardsMock,
        useDelete: useDeleteDashboardMock,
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

vi.mock("@/clients/dashboards/PublishSettingsClient/PublishSettingsClient", () => {
  return { PublishSettingsClient: { getPublishSettings: getPublishSettingsMock, savePublishSettings: savePublishSettingsMock } };
});

vi.mock("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads", () => {
  return {
    loadPublishMapInputs: async (options: Parameters<typeof loadPublishMapsMock>[0]) => {
      return { maps: await loadPublishMapsMock(options), inputsByMapId: new Map() };
    },
  };
});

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
        deleteDatasetsForDashboard: deleteSnapshotsMock,
        deleteSnapshotGeneration: deleteSnapshotGenerationMock,
        reconcileDatasetsForDashboard: reconcileSnapshotsMock,
        uploadDataset: uploadDatasetMock,
      },
    };
  },
);

vi.mock(
  "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots",
  () => {
    return {
      prepareMapSnapshots: prepareMapSnapshotsMock,
      uploadMapSnapshots: uploadMapSnapshotsMock,
    };
  },
);

/** Dashboard client available to dashboard client tests. */
export const { DashboardClient } =
  await import("@/clients/dashboards/DashboardClient/DashboardClient");

export {
  apiPostMock,
  bulkDeleteDashboardsMock,
  dbDeleteEqMock,
  dbDeleteMock,
  dbDeleteSelectMock,
  dbDeleteSingleMock,
  dbDeleteThrowOnErrorMock,
  dbEqMock,
  dbFromMock,
  dbIsMock,
  dbSelectMock,
  dbThrowOnErrorMock,
  dbUpdateMock,
  deleteDashboardMock,
  deleteSnapshotGenerationMock,
  deleteSnapshotsMock,
  downloadDatasetMock,
  getDashboardByIdMock,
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
  useBulkDeleteDashboardsMock,
  useDeleteDashboardMock,
  uuidMock,
};
