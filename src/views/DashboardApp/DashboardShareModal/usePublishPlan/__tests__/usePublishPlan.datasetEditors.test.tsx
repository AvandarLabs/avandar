import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  waitFor,
} from "@testing-library/react";
import {
  useState,
} from "react";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  PublishSettings,
} from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import {
  createPartialDoubleForTest,
} from "$/test-utils/createPartialDoubleForTest";
import {
  loadPublishMaps,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import {
  fireEvent,
  render,
  screen,
  within,
} from "@/test-utils";
import {
  PublishingAdvancedOptions,
} from "../../PublishingAdvancedOptions";
import {
  usePublishPlan,
} from "../usePublishPlan";
import type {
  useDashboardPublishingControl,
} from "../../useDashboardPublishingControl/useDashboardPublishingControl";

import {
  DATASET_ID,
  MAP_DATASET_ID,
  MAP_ID,
  WHOLE_DATASET,
  CUSTOM,
  MAPS,
  readColumns,
  publish,
  settingsState,
  COLUMNS,
  makeDashboard,
  renderPlan,
  renderShareDialog,
} from "./usePublishPlanTestHelpers";

describe("usePublishPlan", () => {
  it("keeps a map-only dataset editable while changing its saved custom choice to the whole dataset", async () => {
    const dashboard = makeDashboard(false);
    const { result, rerender } = renderPlan({ dashboard });
    await waitFor(() => {
      return expect(result.current.sliceDatasets).toMatchObject([
        { id: DATASET_ID, name: "Cases", columns: COLUMNS },
      ]);
    });
    expect(result.current.plan?.datasets).toEqual([]);

    rerender({
      dashboard,
      settings: WHOLE_DATASET,
      savedSettings: CUSTOM,
      targetVisibility: "public",
    });

    expect(
      result.current.sliceDatasets.map(({ name }) => {
        return name;
      }),
    ).toEqual(["Cases"]);
    expect(result.current.plan?.datasets).toEqual([]);
    expect(result.current.plan?.blockers).toEqual([]);
  });

  it.each([true, false])(
    "describes a map-only dataset using map settings (chart dataset included: %s)",
    async (withChart) => {
      vi.mocked(loadPublishMaps).mockResolvedValue([
        {
          mapId: MAP_ID,
          name: "Coverage",
          reads: [
            {
              datasetId: MAP_DATASET_ID,
              datasetName: "Districts",
              columnNames: ["district"],
            },
          ],
        },
      ]);
      settingsState.current = PublishSettings.withSlice({
        settings: CUSTOM,
        datasetId: MAP_DATASET_ID,
        slice: { mode: "custom", columns: ["district"], rowFilters: [] },
      });
      renderShareDialog({ dashboard: makeDashboard(withChart) });
      fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
      fireEvent.click(
        await screen.findByRole("button", { name: "Districts Custom" }),
      );

      const hint =
        "Map settings decide what each map publishes from this dataset.";
      expect(await screen.findByText(hint)).toBeInTheDocument();
      expect(
        screen.queryByText(
          /uploads just the columns your visualizations read/u,
        ),
      ).not.toBeInTheDocument();

      const mapEditor = within(
        screen.getByRole("region", { name: "Districts Custom" }),
      );
      expect(
        mapEditor.queryByText(/Publish only the columns your dashboard reads/u),
      ).not.toBeInTheDocument();
      expect(
        mapEditor.queryByText(/Publish every column, all rows/u),
      ).not.toBeInTheDocument();
      fireEvent.click(await mapEditor.findByRole("radio", { name: "Default" }));
      expect(
        screen.getByRole("button", { name: "Districts Maps" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/so every column will be published/u),
      ).not.toBeInTheDocument();

      if (withChart) {
        fireEvent.click(screen.getByRole("button", { name: "Cases Custom" }));
        const chartEditor = within(
          await screen.findByRole("region", { name: "Cases Custom" }),
        );
        expect(chartEditor.queryByText(hint)).not.toBeInTheDocument();
        expect(
          chartEditor.getByText(/Publish every column, all rows/u),
        ).toBeInTheDocument();
        expect(
          chartEditor.getByRole("radio", {
            name: "Only what's queried (recommended)",
          }),
        ).toBeInTheDocument();
      }
      expect(publish).not.toHaveBeenCalled();
    },
  );

  it("offers a separate retry for map editor columns while a validated plan stays publishable", async () => {
    vi.mocked(loadPublishMaps).mockResolvedValue([
      {
        mapId: MAP_ID,
        name: "Coverage",
        reads: [
          {
            datasetId: MAP_DATASET_ID,
            datasetName: "Districts",
            columnNames: ["district"],
          },
        ],
      },
    ]);
    settingsState.current = PublishSettings.withSlice({
      settings: CUSTOM,
      datasetId: MAP_DATASET_ID,
      slice: { mode: "custom", columns: ["district"], rowFilters: [] },
    });
    readColumns.mockImplementation(async (ids) => {
      if (ids.includes(MAP_DATASET_ID)) {
        throw new Error("Column metadata unavailable");
      }
    });
    renderShareDialog({ dashboard: makeDashboard(true) });
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));

    const notice = await screen.findByText(
      "We couldn't load the columns for datasets used by maps.",
    );
    expect(notice).toBeInTheDocument();
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(action).toBeEnabled();
    expect(
      screen.getByText(/"Counties" uses county from "Cases"/u),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cases Custom" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Districts Custom" }),
    ).not.toBeInTheDocument();

    readColumns.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("button", { name: "Districts Custom" }),
    ).toBeInTheDocument();
    expect(loadPublishMaps).toHaveBeenCalledTimes(1);
    fireEvent.click(action);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("keeps the focused dataset editor mounted while its first custom choice loads maps", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const dashboard = makeDashboard(true);
    const pendingMaps = Promise.withResolvers<typeof MAPS>();
    vi.mocked(loadPublishMaps).mockReturnValue(pendingMaps.promise);

    function Options(): React.ReactNode {
      const [settings, setSettings] = useState(WHOLE_DATASET);
      const preview = usePublishPlan({
        dashboard,
        settings,
        savedSettings: WHOLE_DATASET,
        targetVisibility: "public",
      });
      return (
        <PublishingAdvancedOptions
          publishing={createPartialDoubleForTest<
            ReturnType<typeof useDashboardPublishingControl>
          >({
            currentDashboard: dashboard,
            targetVisibility: "public",
            publishSettings: settings,
            onPublishSettingsChange: setSettings,
            sliceDatasets: preview.sliceDatasets,
            isPublishPlanLoading: preview.isLoading,
          })}
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Options />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
    const accordion = await screen.findByRole("button", {
      name: "Cases All columns",
    });
    fireEvent.click(accordion);
    const choice = await screen.findByRole("radio", {
      name: "Custom selection",
    });
    choice.focus();
    fireEvent.click(choice);

    expect(loadPublishMaps).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("radio", { name: "Custom selection" })).toBe(
      choice,
    );
    expect(choice).toHaveFocus();
    expect(accordion).toHaveAttribute("aria-expanded", "true");

    await act(async () => {
      pendingMaps.resolve(MAPS);
    });
    expect(choice).toBeChecked();
    expect(choice).toHaveFocus();
  });
});

await vi.hoisted(async () => {
  await import("./usePublishPlanTestHelpers");
});
