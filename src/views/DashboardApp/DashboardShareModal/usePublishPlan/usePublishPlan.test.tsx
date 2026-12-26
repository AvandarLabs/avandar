import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { fireEvent, render, screen } from "@/test-utils";
import { PublishingAdvancedOptions } from "../PublishingAdvancedOptions";
import { useState } from "react";
import { createTestDashboard } from "../useDashboardPublishingControl/__tests__/useDashboardPublishingControl.testFixtures";
import { usePublishPlan } from "./usePublishPlan";
import type { useDashboardPublishingControl } from "../useDashboardPublishingControl/useDashboardPublishingControl";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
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
const readChartColumns = vi.fn<() => Promise<void>>();
const DATASET = createPartialDoubleForTest<Dataset.T>({ id: DATASET_ID, name: "Cases" });
const COLUMNS = ["county", "cases"].map((name) => {
  return createPartialDoubleForTest<DatasetColumn.T>({ id: name, datasetId: DATASET_ID, name, dataType: "varchar" });
});

vi.mock("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads", () => {
  return { loadPublishMaps: vi.fn() };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: (options: { where: { id: { in: Dataset.Id[] } }; useQueryOptions: { enabled: boolean } }) => {
        const ids = options.where.id.in;
        const query = useQuery({
          queryKey: ["datasets", ids],
          queryFn: async () => [DATASET].filter(({ id }) => ids.includes(id)),
          enabled: options.useQueryOptions.enabled,
        });
        return [query.data, query.isLoading, query];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: (options: { where: { dataset_id: { in: Dataset.Id[] } }; useQueryOptions: { enabled: boolean } }) => {
        const ids = options.where.dataset_id.in;
        const query = useQuery({
          queryKey: ["columns", ids],
          queryFn: async () => {
            await readChartColumns();
            return COLUMNS.filter(({ datasetId }) => ids.includes(datasetId));
          },
          enabled: options.useQueryOptions.enabled,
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
  return { useCurrentWorkspace: () => ({ id: "ws-1" }) };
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

describe("usePublishPlan", () => {
  beforeEach(() => {
    readChartColumns.mockReset().mockResolvedValue(undefined);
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
    readChartColumns.mockRejectedValueOnce(new Error("Metadata unavailable"));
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

  it("identifies a failed public map check while retaining the chart choices", async () => {
    const error = new Error("map unavailable");
    vi.mocked(loadPublishMaps).mockRejectedValue(error);
    const { result } = renderPlan({ dashboard: makeDashboard(true) });

    await waitFor(() => expect(result.current.issue).toEqual({ kind: "map_data", error }));
    expect(result.current.plan).toBeUndefined();
    expect(result.current.sliceDatasets).toMatchObject([{ name: "Cases" }]);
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
