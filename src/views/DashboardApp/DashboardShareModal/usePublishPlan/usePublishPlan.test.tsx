import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { fireEvent, render, screen, within } from "@/test-utils";
import { DashboardShareModal } from "../DashboardShareModal";
import { PublishingAdvancedOptions } from "../PublishingAdvancedOptions";
import { createTestDashboard } from "../useDashboardPublishingControl/__tests__/useDashboardPublishingControl.testFixtures";
import { usePublishPlan } from "./usePublishPlan";
import type { ShareResourcePublishing } from "@/components/permissions/ShareResourceModal/ShareResourceModal.types";
import type { useDashboardPublishingControl } from "../useDashboardPublishingControl/useDashboardPublishingControl";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const MAP_DATASET_ID = "00000000-0000-4000-8000-000000000003" as Dataset.Id;
const MISSING_DATASET_ID = "00000000-0000-4000-8000-000000000004" as Dataset.Id;
const MAP_ID = "00000000-0000-4000-8000-000000000002" as AvaMap.Id;
const WHOLE_DATASET = PublishSettings.withSlice({
  settings: PublishSettings.makeEmpty(),
  datasetId: DATASET_ID,
  slice: { mode: "all_columns" },
});
const CUSTOM = PublishSettings.withSlice({
  settings: PublishSettings.makeEmpty(),
  datasetId: DATASET_ID,
  slice: { mode: "custom", columns: ["cases"], rowFilters: [] },
});
const MAPS = [{
  mapId: MAP_ID,
  name: "Coverage",
  reads: [{ datasetId: DATASET_ID, datasetName: "Cases", columnNames: ["county"] }],
}];
const readDatasets = vi.fn<(ids: Dataset.Id[]) => Promise<void>>();
const readColumns = vi.fn<(ids: Dataset.Id[]) => Promise<void>>();
const publish = vi.fn();
const unpublish = vi.fn();
let savedSettings: PublishSettings.T;
const DATASET = createPartialDoubleForTest<Dataset.T>({ id: DATASET_ID, name: "Cases" });
const COLUMNS = ["county", "cases"].map((name) => {
  return createPartialDoubleForTest<DatasetColumn.T>({ id: name, datasetId: DATASET_ID, name, dataType: "varchar" });
});

type MetadataQueryOptions = {
  enabled: boolean;
  refetchOnMount?: "always";
  staleTime?: number;
};

vi.mock("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads", () => {
  return { loadPublishMaps: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: (options: { where: { id: { in: Dataset.Id[] } }; useQueryOptions: MetadataQueryOptions }) => {
        const ids = options.where.id.in;
        const query = useQuery({
          queryKey: ["datasets", ids],
          queryFn: async () => {
            await readDatasets(ids);
            return [DATASET].filter(({ id }) => ids.includes(id));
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
      useGetAll: (options: { where: { dataset_id: { in: Dataset.Id[] } }; useQueryOptions: MetadataQueryOptions }) => {
        const ids = options.where.dataset_id.in;
        const query = useQuery({
          queryKey: ["columns", ids],
          queryFn: async () => {
            await readColumns(ids);
            const mapColumn = createPartialDoubleForTest<DatasetColumn.T>({
              id: "map-district", datasetId: MAP_DATASET_ID, name: "district", dataType: "varchar",
            });
            return [...COLUMNS, mapColumn].filter(({ datasetId }) => ids.includes(datasetId));
          },
          ...options.useQueryOptions,
        });
        return [query.data, query.isLoading, query];
      },
    },
  };
});

vi.mock("../PublishMapLayersPreview/PublishMapLayersPreview", () => {
  return { PublishMapLayersPreview: () => null };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return { useCurrentWorkspace: () => ({ id: "ws-1", slug: "workspace" }) };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      usePublishDashboard: () => [publish, false],
      useUnpublishDashboard: () => [unpublish, false],
      useValidateDashboardSlug: () => [vi.fn(), false],
    },
  };
});

vi.mock("@/clients/dashboards/PublishSettingsClient/PublishSettingsClient", () => {
  return { PublishSettingsClient: {
    useGetPublishSettings: () => [
      { settings: savedSettings, updatedAt: undefined },
      false,
      { isFetching: false, isError: false },
    ],
  } };
});

vi.mock("@/components/permissions/ShareResourceModal/ShareResourceModal", () => {
  return {
    ShareResourceModal: ({ publishing }: { publishing: ShareResourcePublishing }) => (
      <>
        <button type="button" onClick={() => publishing.onGeneralAccessChange("public")}>Public audience</button>
        <button type="button" onClick={() => publishing.onGeneralAccessChange("workspace")}>Workspace audience</button>
        <button type="button" onClick={() => publishing.onGeneralAccessChange("private")}>Private audience</button>
        {publishing.section}
        {publishing.actions}
      </>
    ),
  };
});

vi.mock("@/components/permissions/useShareButtonState", () => {
  return { useShareButtonState: () => ({ canManageShares: true, isLoadingRole: false }) };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return { useHasPermission: () => true };
});

vi.mock("@/lib/hooks/browser/useOfflineGate/useOfflineGate", () => {
  return { useOfflineGate: () => ({ isBlocked: false }) };
});

vi.mock("../DashboardMapAudienceAlert/DashboardMapAudienceAlert", () => {
  return { DashboardMapAudienceAlert: () => null };
});

vi.mock("../PublishDashboardStatus/PublishDashboardStatus", () => {
  return { PublishDashboardStatus: () => null };
});

vi.mock("../ShareableLimitReachedModal/ShareableLimitReachedModal", () => {
  return { ShareableLimitReachedModal: () => null };
});

vi.mock("../useShareableDashboardLimit/useShareableDashboardLimit", () => {
  return { useShareableDashboardLimit: () => ({ isBlocked: false }) };
});

function makeDashboard(withChart: boolean): Dashboard.T {
  const dashboard = createTestDashboard("public");
  return {
    ...dashboard,
    config: {
      ...dashboard.config,
      content: [
        { type: "Map", props: { id: "map", mapId: MAP_ID } },
        ...(withChart ? [{
          type: "DataViz",
          props: { id: "chart", nlQuery: { rawSql: `SELECT county FROM "${DATASET_ID}"`, prompt: "Counties" } },
        }] : []),
      ],
    },
  };
}

function renderPlan(
  options: Partial<Parameters<typeof usePublishPlan>[0]> = {},
): ReturnType<typeof renderHook<ReturnType<typeof usePublishPlan>, Parameters<typeof usePublishPlan>[0]>> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(usePublishPlan, {
    initialProps: {
      dashboard: makeDashboard(false),
      targetVisibility: "public",
      settings: CUSTOM,
      savedSettings: CUSTOM,
      ...options,
    },
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  });
}

function renderShareDialog(
  dashboard: Dashboard.T,
  options: { staleTime?: number; queryClient?: QueryClient } = {},
): QueryClient {
  const queryClient = options.queryClient ?? new QueryClient({ defaultOptions: {
    queries: { retry: false, staleTime: options.staleTime ?? Infinity },
  } });
  render(
    <QueryClientProvider client={queryClient}>
      <DashboardShareModal dashboard={dashboard} hasUnsavedChanges={false} onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  return queryClient;
}

describe("usePublishPlan", () => {
  beforeEach(() => {
    readDatasets.mockReset().mockResolvedValue(undefined);
    readColumns.mockReset().mockResolvedValue(undefined);
    publish.mockReset();
    unpublish.mockReset();
    savedSettings = CUSTOM;
    vi.mocked(loadPublishMaps).mockReset();
    vi.mocked(loadPublishMaps).mockResolvedValue(MAPS);
  });

  it.each([
    ["workspace", CUSTOM],
    ["public", WHOLE_DATASET],
  ] as const)("plans without reading maps for target %s and the given choices", async (targetVisibility, settings) => {
    const { result } = renderPlan({ targetVisibility, settings, savedSettings: settings });

    await waitFor(() => expect(result.current.plan).toBeDefined());
    expect(loadPublishMaps).not.toHaveBeenCalled();
  });

  it("waits for maps when a public dashboard has custom choices", async () => {
    const pendingMaps = Promise.withResolvers<typeof MAPS>();
    vi.mocked(loadPublishMaps).mockReturnValue(pendingMaps.promise);
    const { result } = renderPlan();

    expect(result.current.plan).toBeUndefined();
    pendingMaps.resolve(MAPS);

    await waitFor(() => expect(result.current.plan?.blockers).toMatchObject([
      { kind: "map_shows_held_back_data", reason: "columns", mapName: "Coverage", datasetName: "Cases" },
    ]));
  });

  it("keeps a map-only dataset editable while changing its saved custom choice to the whole dataset", async () => {
    const dashboard = makeDashboard(false);
    const { result, rerender } = renderPlan({ dashboard });
    await waitFor(() => expect(result.current.sliceDatasets).toMatchObject([{ id: DATASET_ID, name: "Cases", columns: COLUMNS }]));
    expect(result.current.plan?.datasets).toEqual([]);

    rerender({ dashboard, settings: WHOLE_DATASET, savedSettings: CUSTOM, targetVisibility: "public" });

    expect(result.current.sliceDatasets.map(({ name }) => name)).toEqual(["Cases"]);
    expect(result.current.plan?.datasets).toEqual([]);
    expect(result.current.plan?.blockers).toEqual([]);
  });

  it("marks chart columns in a custom selection using the default data scope", async () => {
    const { result } = renderPlan({ dashboard: makeDashboard(true), targetVisibility: "workspace" });

    await waitFor(() => expect(result.current.sliceDatasets).toMatchObject([
      { name: "Cases", queriedColumns: ["county"], treatAsAllColumns: false },
    ]));
    expect(result.current.plan?.datasets[0]?.columns).toEqual(["cases"]);
  });

  it("offers a retry for chart metadata and plans the warning after the retry succeeds", async () => {
    readColumns.mockRejectedValueOnce(new Error("Metadata unavailable"));
    const { result } = renderPlan({ dashboard: makeDashboard(true), targetVisibility: "workspace" });

    await waitFor(() => expect(result.current.issue).toEqual({ kind: "chart_data" }));
    expect(result.current.plan).toBeUndefined();
    act(() => {
      result.current.retry();
    });
    await waitFor(() => expect(result.current.plan?.warnings).toMatchObject([
      { kind: "held_back_columns", chartName: "Counties", columnNames: ["county"] },
    ]));
    expect(result.current.issue).toBeUndefined();
  });

  it("verifies cached chart metadata when the share dialog opens", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    queryClient.setQueryData(["datasets", [DATASET_ID]], [DATASET]);
    queryClient.setQueryData(["columns", [DATASET_ID]], COLUMNS);
    const datasets = Promise.withResolvers<void>();
    const columns = Promise.withResolvers<void>();
    readDatasets.mockReturnValueOnce(datasets.promise);
    readColumns.mockReturnValueOnce(columns.promise);
    vi.mocked(loadPublishMaps).mockResolvedValue([]);

    renderShareDialog(makeDashboard(true), { queryClient });
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(readDatasets).toHaveBeenCalledTimes(1);
    expect(readColumns).toHaveBeenCalledTimes(1);
    expect(action).toBeDisabled();

    await act(async () => {
      datasets.resolve();
    });
    expect(action).toBeDisabled();

    await act(async () => {
      columns.resolve();
    });
    await waitFor(() => expect(action).toBeEnabled());
    expect(screen.getByText(/"Counties" uses county from "Cases"/u)).toBeInTheDocument();
    expect(readDatasets).toHaveBeenCalledTimes(1);
    expect(readColumns).toHaveBeenCalledTimes(1);
  });

  it.each(["datasets", "columns"] as const)("waits for chart %s during a background refresh without remounting the editor", async (queryName) => {
    vi.mocked(loadPublishMaps).mockResolvedValue([]);
    const queryClient = renderShareDialog(makeDashboard(true));
    const action = screen.getByRole("button", { name: "Update & republish" });
    await waitFor(() => expect(action).toBeEnabled());

    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cases Custom" }));
    const county = await screen.findByRole("checkbox", { name: /^county/u });
    expect(county).not.toBeChecked();
    fireEvent.click(county);
    county.focus();

    const refresh = Promise.withResolvers<void>();
    const readMetadata = queryName === "datasets" ? readDatasets : readColumns;
    readMetadata.mockReturnValueOnce(refresh.promise);
    act(() => {
      void queryClient.invalidateQueries({ queryKey: [queryName, [DATASET_ID]] });
    });
    await waitFor(() => {
      expect(readMetadata).toHaveBeenCalledTimes(2);
      expect(action).toBeDisabled();
    });
    expect(screen.getByRole("checkbox", { name: /^county/u })).toBe(county);
    expect(county).toHaveFocus();
    expect(county).toBeChecked();
    fireEvent.click(action);
    expect(publish).not.toHaveBeenCalled();

    await act(async () => {
      refresh.reject(new Error("Metadata refresh unavailable"));
    });
    expect(await screen.findByText("We couldn't load the data needed to check what this dashboard will publish.")).toBeInTheDocument();
    expect(action).toBeDisabled();
    expect(county).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(action).toBeEnabled());
    expect(screen.getByRole("checkbox", { name: /^county/u })).toBe(county);
    expect(county).toBeChecked();
    expect(readMetadata).toHaveBeenCalledTimes(3);
  });

  it("identifies a failed public map check while retaining the chart choices", async () => {
    const error = new Error("map unavailable");
    vi.mocked(loadPublishMaps).mockRejectedValue(error);
    const { result } = renderPlan({ dashboard: makeDashboard(true) });

    await waitFor(() => expect(result.current.issue).toEqual({ kind: "map_data", error }));
    expect(result.current.plan).toBeUndefined();
    expect(result.current.sliceDatasets).toMatchObject([{ name: "Cases" }]);
  });

  it("shows chart blockers and warnings alongside a failed map check", async () => {
    vi.mocked(loadPublishMaps).mockRejectedValue(new Error("map source unavailable"));
    savedSettings = PublishSettings.withSlice({
      settings: CUSTOM,
      datasetId: DATASET_ID,
      slice: { mode: "custom", columns: ["cases", "region"], rowFilters: [] },
    });
    renderShareDialog(makeDashboard(true));

    expect(await screen.findByText(/A map could not be prepared for publishing/u)).toBeInTheDocument();
    expect(await screen.findByText(/"Cases" no longer has region/u)).toBeInTheDocument();
    expect(screen.getByText(/"Counties" uses county from "Cases"/u)).toBeInTheDocument();
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(action).toBeDisabled();
    fireEvent.click(action);
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([true, false])("describes a map-only dataset using map settings (chart dataset included: %s)", async (withChart) => {
    vi.mocked(loadPublishMaps).mockResolvedValue([{
      mapId: MAP_ID,
      name: "Coverage",
      reads: [{ datasetId: MAP_DATASET_ID, datasetName: "Districts", columnNames: ["district"] }],
    }]);
    savedSettings = PublishSettings.withSlice({
      settings: CUSTOM,
      datasetId: MAP_DATASET_ID,
      slice: { mode: "custom", columns: ["district"], rowFilters: [] },
    });
    renderShareDialog(makeDashboard(withChart));
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    fireEvent.click(await screen.findByRole("button", { name: "Districts Custom" }));

    const hint = "Map settings decide what each map publishes from this dataset.";
    expect(await screen.findByText(hint)).toBeInTheDocument();
    expect(screen.queryByText(/uploads just the columns your visualizations read/u)).not.toBeInTheDocument();

    const mapEditor = within(screen.getByRole("region", { name: "Districts Custom" }));
    expect(mapEditor.queryByText(/Publish only the columns your dashboard reads/u)).not.toBeInTheDocument();
    expect(mapEditor.queryByText(/Publish every column, all rows/u)).not.toBeInTheDocument();
    fireEvent.click(await mapEditor.findByRole("radio", { name: "Default" }));
    expect(screen.getByRole("button", { name: "Districts Maps" })).toBeInTheDocument();
    expect(screen.queryByText(/so every column will be published/u)).not.toBeInTheDocument();

    if (withChart) {
      fireEvent.click(screen.getByRole("button", { name: "Cases Custom" }));
      const chartEditor = within(await screen.findByRole("region", { name: "Cases Custom" }));
      expect(chartEditor.queryByText(hint)).not.toBeInTheDocument();
      expect(chartEditor.getByText(/Publish every column, all rows/u)).toBeInTheDocument();
      expect(chartEditor.getByRole("radio", { name: "Only what's queried (recommended)" })).toBeInTheDocument();
    }
    expect(publish).not.toHaveBeenCalled();
  });

  it("offers a separate retry for map editor columns while a validated plan stays publishable", async () => {
    vi.mocked(loadPublishMaps).mockResolvedValue([{
      mapId: MAP_ID,
      name: "Coverage",
      reads: [{ datasetId: MAP_DATASET_ID, datasetName: "Districts", columnNames: ["district"] }],
    }]);
    savedSettings = PublishSettings.withSlice({
      settings: CUSTOM,
      datasetId: MAP_DATASET_ID,
      slice: { mode: "custom", columns: ["district"], rowFilters: [] },
    });
    readColumns.mockImplementation(async (ids) => {
      if (ids.includes(MAP_DATASET_ID)) {
        throw new Error("Column metadata unavailable");
      }
    });
    renderShareDialog(makeDashboard(true));
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));

    const notice = await screen.findByText("We couldn't load the columns for datasets used by maps.");
    expect(notice).toBeInTheDocument();
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(action).toBeEnabled();
    expect(screen.getByText(/"Counties" uses county from "Cases"/u)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cases Custom" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Districts Custom" })).not.toBeInTheDocument();

    readColumns.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Districts Custom" })).toBeInTheDocument();
    expect(loadPublishMaps).toHaveBeenCalledTimes(1);
    fireEvent.click(action);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([0, Infinity])("waits for current map reads on returning to public with cached results (default stale time %s)", async (staleTime) => {
    const mapRefresh = Promise.withResolvers<typeof MAPS>();
    const validatedMaps = [{
      ...MAPS[0]!,
      reads: [{ datasetId: DATASET_ID, datasetName: "Cases", columnNames: ["cases"] }],
    }];
    vi.mocked(loadPublishMaps).mockResolvedValueOnce(validatedMaps).mockReturnValueOnce(mapRefresh.promise).mockResolvedValue(MAPS);
    renderShareDialog(makeDashboard(true), { staleTime });
    const action = screen.getByRole("button", { name: "Update & republish" });
    await waitFor(() => expect(action).toBeEnabled());

    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    const dataset = await screen.findByRole("button", { name: "Cases Custom" });
    fireEvent.click(dataset);
    const radio = await screen.findByRole("radio", { name: "Custom selection" });
    radio.focus();

    fireEvent.click(screen.getByRole("button", { name: "Workspace audience" }));
    fireEvent.click(screen.getByRole("button", { name: "Public audience" }));

    expect(loadPublishMaps).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Update & republish" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Custom selection" })).toBe(radio);
    expect(radio).toHaveFocus();
    expect(screen.getByText(/"Counties" uses county from "Cases"/u)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update & republish" }));
    expect(publish).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Private audience" }));
    const unpublishAction = screen.getByRole("button", { name: "Unpublish" });
    expect(unpublishAction).toBeEnabled();
    fireEvent.click(unpublishAction);
    expect(unpublish).toHaveBeenCalledTimes(1);

    await act(async () => {
      mapRefresh.resolve(MAPS);
    });
    fireEvent.click(screen.getByRole("button", { name: "Public audience" }));
    expect(await screen.findByText(/The map "Coverage" shows county from "Cases"/u)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update & republish" })).toBeDisabled();
  });

  it("names the charts that reference an unavailable dataset as a source", async () => {
    const dashboard = makeDashboard(true);
    renderShareDialog({
      ...dashboard,
      config: {
        ...dashboard.config,
        content: [
          {
            type: "DataViz",
            props: { id: "missing-chart", nlQuery: {
              rawSql: `SELECT county FROM "${MISSING_DATASET_ID}"`, prompt: "County trends",
            } },
          },
          {
            type: "DataViz",
            props: { id: "other-chart", nlQuery: {
              rawSql: `SELECT '${MISSING_DATASET_ID}' AS label FROM "${DATASET_ID}"`, prompt: "Source labels",
            } },
          },
        ],
      },
    });

    expect(await screen.findByText("A dataset used by County trends is unavailable. Open each affected chart and choose a dataset you can access.")).toBeInTheDocument();
    expect(screen.queryByText(/A dataset used by .*Source labels/u)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update & republish" })).toBeDisabled();
  });

  it.each([true, false])("shows one missing dataset diagnostic per untitled chart (named chart included: %s)", async (hasNamedChart) => {
    const dashboard = makeDashboard(true);
    const unavailableQuery = `SELECT county FROM "${MISSING_DATASET_ID}"`;
    renderShareDialog({
      ...dashboard,
      config: {
        ...dashboard.config,
        content: [
          {
            type: "DataViz",
            props: { id: "counties", nlQuery: { rawSql: unavailableQuery } },
          },
          {
            type: "DataViz",
            props: { id: "regions", nlQuery: { rawSql: unavailableQuery, prompt: "  " } },
          },
          {
            type: "DataViz",
            props: { id: "source-labels", nlQuery: {
              rawSql: `SELECT '${MISSING_DATASET_ID}' AS label FROM "${DATASET_ID}"`,
            } },
          },
          ...(hasNamedChart ? [{
            type: "DataViz",
            props: { id: "county-trends", nlQuery: {
              rawSql: unavailableQuery, prompt: "County trends",
            } },
          }] : []),
        ],
      },
    });

    expect(await screen.findAllByText(
      "A dataset used by Untitled chart is unavailable. Open each affected chart and choose a dataset you can access.",
    )).toHaveLength(2);
    if (hasNamedChart) {
      expect(screen.getByText(
        "A dataset used by County trends is unavailable. Open each affected chart and choose a dataset you can access.",
      )).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Update & republish" })).toBeDisabled();
  });

  it("keeps the focused dataset editor mounted while its first custom choice loads maps", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const dashboard = makeDashboard(true);
    const pendingMaps = Promise.withResolvers<typeof MAPS>();
    vi.mocked(loadPublishMaps).mockReturnValue(pendingMaps.promise);

    function Options(): React.ReactNode {
      const [settings, setSettings] = useState(WHOLE_DATASET);
      const preview = usePublishPlan({ dashboard, settings, savedSettings: WHOLE_DATASET, targetVisibility: "public" });
      return <PublishingAdvancedOptions publishing={
        createPartialDoubleForTest<ReturnType<typeof useDashboardPublishingControl>>({
          currentDashboard: dashboard,
          targetVisibility: "public",
          publishSettings: settings,
          onPublishSettingsChange: setSettings,
          sliceDatasets: preview.sliceDatasets,
          isPublishPlanLoading: preview.isLoading,
        })
      } />;
    }

    render(<QueryClientProvider client={queryClient}><Options /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    const accordion = await screen.findByRole("button", { name: "Cases All columns" });
    fireEvent.click(accordion);
    const choice = await screen.findByRole("radio", { name: "Custom selection" });
    choice.focus();
    fireEvent.click(choice);

    expect(loadPublishMaps).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: "Custom selection" })).toBe(choice);
    expect(choice).toHaveFocus();
    expect(accordion).toHaveAttribute("aria-expanded", "true");

    await act(async () => {
      pendingMaps.resolve(MAPS);
    });
    expect(choice).toBeChecked();
    expect(choice).toHaveFocus();
  });
});
