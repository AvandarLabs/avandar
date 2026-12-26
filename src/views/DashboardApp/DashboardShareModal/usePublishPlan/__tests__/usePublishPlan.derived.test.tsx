import { waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishDatasetInputs } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { fireEvent, screen, within } from "@/test-utils";
import {
  DATASET_ID,
  MAP_DATASET_ID,
  MAP_ID,
  makeDashboard,
  renderPlan,
  renderShareDialog,
  settingsState,
} from "./usePublishPlanTestHelpers";

const derived = {
  datasetId: DATASET_ID,
  datasetName: "Cases",
  sourceReads: [
    {
      datasetId: MAP_DATASET_ID,
      datasetName: "Districts",
      columnNames: ["district"],
      availableColumns: ["district"],
    },
  ],
};
const limited = PublishSettings.withSlice({
  settings: PublishSettings.makeEmpty(),
  datasetId: MAP_DATASET_ID,
  slice: { mode: "custom", columns: [], rowFilters: [] },
});

describe("derived dataset preview", () => {
  it.each(["public", "workspace"] as const)(
    "shows chart guidance for %s sharing",
    async (visibility) => {
      settingsState.current = PublishSettings.withSlice({
        settings: limited,
        datasetId: DATASET_ID,
        slice: { mode: "queried" },
      });
      vi.mocked(loadPublishDatasetInputs).mockResolvedValue({
        maps: [],
        derivedDatasets: [derived],
        datasets: [],
        datasetColumns: [],
        inputsByMapId: new Map(),
      });
      renderShareDialog({ dashboard: makeDashboard(true) });
      if (visibility === "workspace") {
        fireEvent.click(
          screen.getByRole("button", { name: "Workspace audience" }),
        );
      }
      expect(
        await screen.findByText(
          /"Cases" uses Districts.*Advanced options.*Custom selection/u,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name:
            visibility === "workspace" ? "Make internal" : "Update & republish",
        }),
      ).toBeDisabled();
    },
  );

  it("uses only chart dependencies after switching to workspace sharing", async () => {
    settingsState.current = limited;
    vi.mocked(loadPublishDatasetInputs).mockResolvedValue({
      maps: [
        {
          mapId: MAP_ID,
          name: "Coverage",
          reads: [
            {
              datasetId: DATASET_ID,
              datasetName: "Cases",
              columnNames: ["county"],
            },
          ],
        },
      ],
      derivedDatasets: [derived],
      datasets: [],
      datasetColumns: [],
      inputsByMapId: new Map(),
    });
    renderShareDialog({ dashboard: makeDashboard(false) });
    expect(
      await screen.findByText(/"Cases" uses Districts/u),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Workspace audience" }));
    await waitFor(() => {
      return expect(
        screen.queryByText(/"Cases" uses Districts/u),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Make internal" })).toBeEnabled();
  });

  it("keeps chart guidance visible when public map inputs fail", async () => {
    settingsState.current = limited;
    vi.mocked(loadPublishDatasetInputs).mockImplementation(
      async ({ visibility }) => {
        if (visibility === "public") {
          throw new Error("Map inputs unavailable");
        }
        return {
          maps: [],
          derivedDatasets: [derived],
          datasets: [],
          datasetColumns: [],
          inputsByMapId: new Map(),
        };
      },
    );
    renderShareDialog({ dashboard: makeDashboard(true) });
    expect(
      await screen.findByText(/"Cases" uses Districts/u),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Update & republish" }),
    ).toBeDisabled();
  });

  it.each(["Whole dataset", "Custom selection"] as const)(
    "keeps the map dataset editor after choosing %s",
    async (choice) => {
      settingsState.current = limited;
      vi.mocked(loadPublishDatasetInputs).mockResolvedValue({
        maps: [
          {
            mapId: MAP_ID,
            name: "Coverage",
            reads: [
              {
                datasetId: DATASET_ID,
                datasetName: "Cases",
                columnNames: ["county"],
                availableColumns: ["county", "cases"],
              },
            ],
          },
        ],
        derivedDatasets: [derived],
        datasets: [],
        datasetColumns: [],
        inputsByMapId: new Map(),
      });
      renderShareDialog({ dashboard: makeDashboard(false) });
      expect(
        await screen.findByText(/"Cases" uses Districts/u),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Update & republish" }),
      ).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Advanced options" }));
      const accordion = await screen.findByRole("button", {
        name: "Cases Maps",
      });
      fireEvent.click(accordion);
      const region = await screen.findByRole("region", { name: "Cases Maps" });
      fireEvent.click(within(region).getByRole("radio", { name: choice }));
      expect(screen.getByRole("radio", { name: choice })).toBeChecked();
      expect(
        screen.queryByText(/"Cases" uses Districts/u),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Cases (Maps|Custom)/u }),
      ).toHaveAttribute("aria-expanded", "true");
    },
  );

  it.each(["public", "workspace"] as const)(
    "requests a choice for a chart in %s",
    async (visibility) => {
      vi.mocked(loadPublishDatasetInputs).mockResolvedValue({
        maps: [],
        derivedDatasets: [derived],
        datasets: [],
        datasetColumns: [],
        inputsByMapId: new Map(),
      });
      const settings = PublishSettings.withSlice({
        settings: limited,
        datasetId: DATASET_ID,
        slice: { mode: "queried" },
      });
      const { result } = renderPlan({
        dashboard: makeDashboard(true),
        settings,
        savedSettings: settings,
        targetVisibility: visibility,
      });
      await waitFor(() => {
        return expect(result.current.plan?.blockers).toContainEqual({
          kind: "derived_dataset_needs_choice",
          datasetId: DATASET_ID,
          datasetName: "Cases",
          limitedSources: [
            { datasetId: MAP_DATASET_ID, datasetName: "Districts" },
          ],
        });
      });
    },
  );

  it.each(["public", "workspace"] as const)(
    "includes map choices for %s visibility",
    async (visibility) => {
      vi.mocked(loadPublishDatasetInputs).mockImplementation(
        async ({ visibility: requested }) => {
          return {
            maps:
              requested === "public"
                ? [
                    {
                      mapId: MAP_ID,
                      name: "Coverage",
                      reads: [
                        {
                          datasetId: DATASET_ID,
                          datasetName: "Cases",
                          columnNames: ["county"],
                        },
                      ],
                    },
                  ]
                : [],
            derivedDatasets: requested === "public" ? [derived] : [],
            datasets: [],
            datasetColumns: [],
            inputsByMapId: new Map(),
          };
        },
      );
      const { result } = renderPlan({
        dashboard: makeDashboard(false),
        settings: limited,
        savedSettings: limited,
        targetVisibility: visibility,
      });
      await waitFor(() => {
        return expect(result.current.plan).toBeDefined();
      });
      expect(
        result.current.plan?.blockers.some((blocker) => {
          return blocker.kind === "derived_dataset_needs_choice";
        }),
      ).toBe(visibility === "public");
    },
  );
});

await vi.hoisted(async () => {
  await import("./usePublishPlanTestHelpers");
});
