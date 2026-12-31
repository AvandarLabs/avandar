/**
 * Module stubs for the collaborators the transition tests never exercise.
 * They hold no shared state, so they live apart from the mock bundle.
 */
import { vi } from "vitest";
import { DATASET_IDS } from "@/clients/dashboards/DashboardClient/__tests__/dashboardTransitionConstants";

vi.mock(
  "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig",
  () => {
    return {
      getDatasetIdsFromDashboardConfig: () => {
        return DATASET_IDS;
      },
    };
  },
);

vi.mock(
  "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder")
      >();
    return {
      DashboardSliceBuilder: {
        ...actual.DashboardSliceBuilder,
        getPublishChartsFromDashboardConfig: () => {
          return [];
        },
        getPageFilterColumnsFromDashboardConfig: () => {
          return [];
        },
      },
    };
  },
);

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: { getAll: vi.fn().mockResolvedValue([]) },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      getById: vi.fn().mockResolvedValue({
        parseStatus: "ready",
        parquetData: new Blob(["open-data-parquet"]),
      }),
    },
  };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      getClientName: () => {
        return "VirtualDatasetClient";
      },
      QueryKeys: {
        getAll: (filters: unknown) => {
          return ["VirtualDatasetClient", "getAll", filters];
        },
      },
      getOne: vi.fn(
        async (filters: { where: { dataset_id: { eq: string } } }) => {
          return {
            datasetId: filters.where.dataset_id.eq,
            rawSql: "SELECT 1",
          };
        },
      ),
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return {
    WorkspaceQuerySession: {
      runQuery: vi.fn().mockResolvedValue(new Blob(["query-parquet"])),
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});
