import {
  act,
  waitFor,
} from "@testing-library/react";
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
  loadPublishMaps,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import {
  fireEvent,
  screen,
} from "@/test-utils";

import {
  DATASET_ID,
  WHOLE_DATASET,
  CUSTOM,
  MAPS,
  publish,
  unpublish,
  settingsState,
  makeDashboard,
  renderPlan,
  renderShareDialog,
} from "./usePublishPlanTestHelpers";

describe("usePublishPlan", () => {
  it.each([
    ["workspace", CUSTOM],
    ["public", WHOLE_DATASET],
  ] as const)(
    "plans without reading maps for target %s and the given choices",
    async (targetVisibility, settings) => {
      const { result } = renderPlan({
        targetVisibility,
        settings,
        savedSettings: settings,
      });

      await waitFor(() => {
        return expect(result.current.plan).toBeDefined();
      });
      expect(loadPublishMaps).not.toHaveBeenCalled();
    },
  );

  it("waits for maps when a public dashboard has custom choices", async () => {
    const pendingMaps = Promise.withResolvers<typeof MAPS>();
    vi.mocked(loadPublishMaps).mockReturnValue(pendingMaps.promise);
    const { result } = renderPlan();

    expect(result.current.plan).toBeUndefined();
    pendingMaps.resolve(MAPS);

    await waitFor(() => {
      return expect(result.current.plan?.blockers).toMatchObject([
        {
          kind: "map_shows_held_back_data",
          reason: "columns",
          mapName: "Coverage",
          datasetName: "Cases",
        },
      ]);
    });
  });

  it("identifies a failed public map check while retaining the chart choices", async () => {
    const error = new Error("map unavailable");
    vi.mocked(loadPublishMaps).mockRejectedValue(error);
    const { result } = renderPlan({ dashboard: makeDashboard(true) });

    await waitFor(() => {
      return expect(result.current.issue).toEqual({ kind: "map_data", error });
    });
    expect(result.current.plan).toBeUndefined();
    expect(result.current.sliceDatasets).toMatchObject([{ name: "Cases" }]);
  });

  it("shows chart blockers and warnings alongside a failed map check", async () => {
    vi.mocked(loadPublishMaps).mockRejectedValue(
      new Error("map source unavailable"),
    );
    settingsState.current = PublishSettings.withSlice({
      settings: CUSTOM,
      datasetId: DATASET_ID,
      slice: { mode: "custom", columns: ["cases", "region"], rowFilters: [] },
    });
    renderShareDialog({ dashboard: makeDashboard(true) });

    expect(
      await screen.findByText(/A map could not be prepared for publishing/u),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/"Cases" no longer has region/u),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/"Counties" uses county from "Cases"/u),
    ).toBeInTheDocument();
    const action = screen.getByRole("button", { name: "Update & republish" });
    expect(action).toBeDisabled();
    fireEvent.click(action);
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([0, Infinity])(
    "waits for current map reads on returning to public with cached results (default stale time %s)",
    async (staleTime) => {
      const mapRefresh = Promise.withResolvers<typeof MAPS>();
      const validatedMaps = [
        {
          ...MAPS[0]!,
          reads: [
            {
              datasetId: DATASET_ID,
              datasetName: "Cases",
              columnNames: ["cases"],
            },
          ],
        },
      ];
      vi.mocked(loadPublishMaps)
        .mockResolvedValueOnce(validatedMaps)
        .mockReturnValueOnce(mapRefresh.promise)
        .mockResolvedValue(MAPS);
      renderShareDialog({ dashboard: makeDashboard(true), ...{ staleTime } });
      const action = screen.getByRole("button", { name: "Update & republish" });
      await waitFor(() => {
        return expect(action).toBeEnabled();
      });

      fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
      const dataset = await screen.findByRole("button", {
        name: "Cases Custom",
      });
      fireEvent.click(dataset);
      const radio = await screen.findByRole("radio", {
        name: "Custom selection",
      });
      radio.focus();

      fireEvent.click(
        screen.getByRole("button", { name: "Workspace audience" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Public audience" }));

      expect(loadPublishMaps).toHaveBeenCalledTimes(2);
      expect(
        screen.getByRole("button", { name: "Update & republish" }),
      ).toBeDisabled();
      expect(screen.getByRole("radio", { name: "Custom selection" })).toBe(
        radio,
      );
      expect(radio).toHaveFocus();
      expect(
        screen.getByText(/"Counties" uses county from "Cases"/u),
      ).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", { name: "Update & republish" }),
      );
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
      expect(
        await screen.findByText(
          /The map "Coverage" shows county from "Cases"/u,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Update & republish" }),
      ).toBeDisabled();
    },
  );
});

await vi.hoisted(async () => {
  await import("./usePublishPlanTestHelpers");
});
