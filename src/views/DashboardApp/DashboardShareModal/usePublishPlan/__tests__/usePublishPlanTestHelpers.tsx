import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  loadPublishDatasetInputs,
  loadPublishMapInputs,
  loadPublishWorkspaceMetadata,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { render } from "@/test-utils";
import { DashboardShareModal } from "../../DashboardShareModal";
import { createTestDashboard } from "../../useDashboardPublishingControl/__tests__/useDashboardPublishingControl.testFixtures";
import { usePublishPlan } from "../usePublishPlan";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ShareResourcePublishing } from "@/components/permissions/ShareResourceModal/ShareResourceModal.types";

/** Mocked map reads for publication preview tests. */
export const mockMapReads = vi.fn();

/** Shared values and setup for publication tests. */
export const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
/** Shared values and setup for publication tests. */
export const MAP_DATASET_ID =
  "00000000-0000-4000-8000-000000000003" as Dataset.Id;
/** Shared values and setup for publication tests. */
export const MISSING_DATASET_ID =
  "00000000-0000-4000-8000-000000000004" as Dataset.Id;
/** Shared values and setup for publication tests. */
export const MAP_ID = "00000000-0000-4000-8000-000000000002" as AvaMap.Id;
/** Shared values and setup for publication tests. */
export const WHOLE_DATASET = PublishSettings.withSlice({
  settings: PublishSettings.makeEmpty(),
  datasetId: DATASET_ID,
  slice: { mode: "all_columns" },
});
/** Shared values and setup for publication tests. */
export const CUSTOM = PublishSettings.withSlice({
  settings: PublishSettings.makeEmpty(),
  datasetId: DATASET_ID,
  slice: { mode: "custom", columns: ["cases"], rowFilters: [] },
});
/** Shared values and setup for publication tests. */
export const MAPS = [
  {
    mapId: MAP_ID,
    name: "Coverage",
    reads: [
      { datasetId: DATASET_ID, datasetName: "Cases", columnNames: ["county"] },
    ],
  },
];
/** Shared values and setup for publication tests. */
export const readDatasets = vi.fn<(ids: Dataset.Id[]) => Promise<void>>();
/** Shared values and setup for publication tests. */
export const readColumns = vi.fn<(ids: Dataset.Id[]) => Promise<void>>();
/** Shared values and setup for publication tests. */
export const publish = vi.fn();
/** Shared values and setup for publication tests. */
export const unpublish = vi.fn();
/** Shared values and setup for publication tests. */
export const settingsState = {
  /** Current publish settings used by the test harness. */
  current: CUSTOM as PublishSettings.T,
};
/** Shared values and setup for publication tests. */
export const DATASET = createPartialDoubleForTest<Dataset.T>({
  id: DATASET_ID,
  name: "Cases",
});
/** Shared values and setup for publication tests. */
export const COLUMNS = ["county", "cases"].map((name) => {
  return createPartialDoubleForTest<DatasetColumn.T>({
    id: name,
    datasetId: DATASET_ID,
    name,
    dataType: "varchar",
  });
});

type MetadataQueryOptions = {
  enabled: boolean;
  refetchOnMount?: "always";
  staleTime?: number;
};

vi.mock(
  "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads",
  () => {
    return { loadPublishMapInputs: vi.fn(), loadPublishWorkspaceMetadata: vi.fn(), loadPublishDatasetInputs: vi.fn() };
  },
);

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: (options: {
        where: { id: { in: Dataset.Id[] } };
        useQueryOptions: MetadataQueryOptions;
      }) => {
        const ids = options.where.id.in;
        const query = useQuery({
          queryKey: ["datasets", ids],
          queryFn: async () => {
            await readDatasets(ids);
            return [DATASET].filter(({ id }) => {
              return ids.includes(id);
            });
          },
          ...options.useQueryOptions,
        });
        return [query.data, query.isLoading, query];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: (options: {
        where: { dataset_id: { in: Dataset.Id[] } };
        useQueryOptions: MetadataQueryOptions;
      }) => {
        const ids = options.where.dataset_id.in;
        const query = useQuery({
          queryKey: ["columns", ids],
          queryFn: async () => {
            await readColumns(ids);
            const mapColumn = createPartialDoubleForTest<DatasetColumn.T>({
              id: "map-district",
              datasetId: MAP_DATASET_ID,
              name: "district",
              dataType: "varchar",
            });
            return [...COLUMNS, mapColumn].filter(({ datasetId }) => {
              return ids.includes(datasetId);
            });
          },
          ...options.useQueryOptions,
        });
        return [query.data, query.isLoading, query];
      },
    },
  };
});

vi.mock("../../PublishMapLayersPreview/PublishMapLayersPreview", () => {
  return {
    PublishMapLayersPreview: () => {
      return null;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "ws-1", slug: "workspace" };
    },
  };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: () => {
        return [publish, false];
      },
      useUnpublishDashboard: () => {
        return [unpublish, false];
      },
      useValidateDashboardSlug: () => {
        return [vi.fn(), false];
      },
    },
  };
});

vi.mock(
  "@/clients/dashboards/PublishSettingsClient/PublishSettingsClient",
  () => {
    return {
      PublishSettingsClient: {
        useGetPublishSettings: () => {
          return [
            { settings: settingsState.current, updatedAt: undefined },
            false,
            { isFetching: false, isError: false },
          ];
        },
      },
    };
  },
);

vi.mock(
  "@/components/permissions/ShareResourceModal/ShareResourceModal",
  () => {
    return {
      ShareResourceModal: ({
        publishing,
      }: {
        publishing: ShareResourcePublishing;
      }) => {
        return (
          <>
            {(
              [
                ["public", "Public audience"],
                ["workspace", "Workspace audience"],
                ["private", "Private audience"],
              ] as const
            ).map(([audience, label]) => {
              return (
                <button
                  key={audience}
                  type="button"
                  onClick={() => {
                    return publishing.onGeneralAccessChange(audience);
                  }}
                >
                  {label}
                </button>
              );
            })}
            {publishing.section}
            {publishing.actions}
          </>
        );
      },
    };
  },
);

vi.mock("@/components/permissions/useShareButtonState", () => {
  return {
    useShareButtonState: () => {
      return { canManageShares: true, isLoadingRole: false };
    },
  };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return {
    useHasPermission: () => {
      return true;
    },
  };
});

vi.mock("@/lib/hooks/browser/useOfflineGate/useOfflineGate", () => {
  return {
    useOfflineGate: () => {
      return { isBlocked: false };
    },
  };
});

function _nullComponent() {
  return null;
}

vi.mock("../../DashboardMapAudienceAlert/DashboardMapAudienceAlert", () => {
  return { DashboardMapAudienceAlert: _nullComponent };
});

vi.mock("../../PublishDashboardStatus/PublishDashboardStatus", () => {
  return { PublishDashboardStatus: _nullComponent };
});

vi.mock("../../ShareableLimitReachedModal/ShareableLimitReachedModal", () => {
  return { ShareableLimitReachedModal: _nullComponent };
});

vi.mock("../../useShareableDashboardLimit/useShareableDashboardLimit", () => {
  return {
    useShareableDashboardLimit: () => {
      return { isBlocked: false };
    },
  };
});

/** Shared values and setup for publication tests. */
export function makeDashboard(withChart: boolean): Dashboard.T {
  const dashboard = createTestDashboard("public");
  return {
    ...dashboard,
    config: {
      ...(dashboard.config as Record<string, unknown>),
      content: [
        { type: "Map", props: { id: "map", mapId: MAP_ID } },
        ...(withChart
          ? [
              {
                type: "DataViz",
                props: {
                  id: "chart",
                  nlQuery: {
                    rawSql: `SELECT county FROM "${DATASET_ID}"`,
                    prompt: "Counties",
                  },
                },
              },
            ]
          : []),
      ],
    },
  };
}

/** Shared values and setup for publication tests. */
export function renderPlan(
  options: Partial<Parameters<typeof usePublishPlan>[0]> = {},
): ReturnType<
  typeof renderHook<
    ReturnType<typeof usePublishPlan>,
    Parameters<typeof usePublishPlan>[0]
  >
> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(usePublishPlan, {
    initialProps: {
      dashboard: makeDashboard(false),
      targetVisibility: "public" as Dashboard.Visibility,
      settings: CUSTOM as PublishSettings.T | undefined,
      savedSettings: CUSTOM as PublishSettings.T | undefined,
      ...options,
    },
    wrapper: ({ children }) => {
      return (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    },
  });
}

/** Shared values and setup for publication tests. */
export function renderShareDialog({
  dashboard,
  staleTime = Infinity,
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime } },
  }),
}: Readonly<{
  dashboard: Dashboard.T;
  staleTime?: number;
  queryClient?: QueryClient;
}>): QueryClient {
  render(
    <QueryClientProvider client={queryClient}>
      <DashboardShareModal
        dashboard={dashboard}
        hasUnsavedChanges={false}
        onClose={vi.fn()}
      />
    </QueryClientProvider>,
  );
  return queryClient;
}

beforeEach(() => {
  readDatasets.mockReset().mockResolvedValue(undefined);
  readColumns.mockReset().mockResolvedValue(undefined);
  publish.mockReset();
  unpublish.mockReset();
  settingsState.current = CUSTOM;
  mockMapReads.mockReset().mockResolvedValue(MAPS);
  vi.mocked(loadPublishWorkspaceMetadata).mockReset().mockResolvedValue({} as never);
  vi.mocked(loadPublishMapInputs).mockReset().mockImplementation((options) => loadPublishDatasetInputs(options));
  vi.mocked(loadPublishDatasetInputs)
    .mockReset()
    .mockImplementation(async ({ visibility }) => {
      const maps =
        visibility === "public"
          ? await mockMapReads({
              dashboard: makeDashboard(false),
              visibility,
            })
          : [];
      return {
        maps,
        derivedDatasets: [],
        datasets: [],
        datasetColumns: [],
        inputsByMapId: new Map(),
      };
    });
});
