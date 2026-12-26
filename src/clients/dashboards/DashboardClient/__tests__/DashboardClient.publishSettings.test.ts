/** Publish settings validation, persistence, and snapshot ordering. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";
import {
  DashboardClient,
  dbUpdateMock,
  deleteSnapshotGenerationMock,
  getDashboardByIdMock,
  getDatasetsMock,
  getDatasetColumnsMock,
  loadPublishMapsMock,
  persistedVisibilityState,
  prepareMapSnapshotsMock,
  savePublishSettingsMock,
  uploadDatasetMock,
  uploadMapSnapshotsMock,
} from "./DashboardClient.transitions.fixtures";
import * as DashboardDatasetReads from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import {
  DASHBOARD_ID,
  DASHBOARD,
  DATASET_IDS,
  WINNING_REVISION,
} from "./dashboardTransitionConstants";
import {
  makeCsvDataset,
  makePublishColumn,
  makePublishSettings,
  setUpDashboardTransitionMocks,
} from "./dashboardTransitionScenarios";
import type {
  PublishChart,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = DATASET_IDS[1];

beforeEach(() => {
  setUpDashboardTransitionMocks();
});

function _makeReviewedPlan(
  options: Readonly<{
    charts?: readonly PublishChart[];
    availableColumns?: readonly string[];
  }> = {},
) {
  return planPublishDatasets({
    settings: makePublishSettings(),
    datasets: DATASET_IDS.map((datasetId) => {
      return {
        id: datasetId,
        name: `Dataset ${datasetId}`,
        availableColumns: options.availableColumns ?? [
          "county",
          "cases",
          "onset",
        ],
      };
    }),
    charts: options.charts ?? [],
    maps: [],
    pageFilterColumns: [],
  });
}

function _makeReorderedPublishScenario(mode: "queried" | "custom"): {
  plan: PublishDatasetsPlan;
  restore: () => void;
  settings: PublishSettings.T;
} {
  const datasetIds = [DATASET_IDS[0], DATASET_IDS[1]];
  const settings: PublishSettings.T = {
    version: 1,
    slices: Object.fromEntries(
      datasetIds.map((datasetId) => {
        return [
          datasetId,
          mode === "queried"
            ? { mode: "queried" }
            : { mode: "custom", columns: ["county"], rowFilters: [] },
        ];
      }),
    ),
  };
  const charts: PublishChart[] = datasetIds.map((datasetId) => {
    return {
      blockId: `chart-${datasetId}`,
      name: "Cases",
      datasetIds: [datasetId],
      reads: getQueryReads(
        `SELECT ${mode === "queried" ? "county, cases, onset" : "*"} FROM "${datasetId}"`,
      ),
    };
  });
  const datasetReads = vi
    .spyOn(DashboardDatasetReads, "getDatasetIdsFromDashboardConfig")
    .mockReturnValue(datasetIds);
  const chartReads = vi
    .spyOn(DashboardSliceBuilder, "getPublishCharts")
    .mockReturnValue(charts);
  getDatasetsMock.mockResolvedValue(datasetIds.toReversed().map(makeCsvDataset));
  getDatasetColumnsMock.mockResolvedValue(
    datasetIds.toReversed().flatMap((datasetId) => {
      return ["onset", "cases", "county"].map((name) => {
        return makePublishColumn(datasetId, name);
      });
    }),
  );
  return {
    restore: () => {
      datasetReads.mockRestore();
      chartReads.mockRestore();
    },
    settings,
    plan: planPublishDatasets({
      settings,
      datasets: datasetIds.map((datasetId) => {
        return {
          id: datasetId,
          name: `Dataset ${datasetId}`,
          availableColumns: ["county", "cases", "onset"],
        };
      }),
      charts,
      maps: [],
      pageFilterColumns: [],
    }),
  };
}

describe("DashboardClient publish settings", () => {
  it.each(["queried", "custom"] as const)(
    "publishes an unchanged %s plan when datasets, columns, and warnings arrive in a different order",
    async (mode) => {
      const { plan, settings, restore } = _makeReorderedPublishScenario(mode);

      const dashboard = await DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
        publishSettings: { settings, expectedUpdatedAt: undefined },
      }).finally(restore);

      expect(dashboard.visibility).toBe("public");
      expect(savePublishSettingsMock).toHaveBeenCalledOnce();
      expect(uploadDatasetMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["column", "row filter", "warning"] as const)(
    "rejects a changed %s in a reordered plan before map preparation or writes",
    async (change) => {
      const { plan, settings, restore } = _makeReorderedPublishScenario("custom");
      if (change === "warning") {
        plan.warnings = plan.warnings.map((warning, index) => {
          return index === 0 && warning.kind === "held_back_columns"
            ? { ...warning, columnNames: ["onset"] }
            : warning;
        });
      } else {
        plan.datasets = plan.datasets.map((dataset, index) => {
          if (index !== 0) {
            return dataset;
          }
          return change === "column"
            ? { ...dataset, columns: ["cases"] }
            : {
                ...dataset,
                rowFilters: [
                  {
                    kind: "enum" as const,
                    columnName: "county",
                    values: ["Alpine"],
                  },
                ],
              };
        });
      }

      await expect(
        DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
          reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
          publishSettings: { settings, expectedUpdatedAt: undefined },
        }).finally(restore),
      ).rejects.toMatchObject({ name: "PublishPreviewStaleError" });

      expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(dbUpdateMock).not.toHaveBeenCalled();
      expect(uploadDatasetMock).not.toHaveBeenCalled();
      expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
    },
  );

  it("rejects a changed dashboard before map preparation or writes", async () => {
    const makeConfig = (selection: string) => {
      return {
        content: [
          {
            type: "DataViz",
            props: {
              id: "cases",
              nlQuery: { rawSql: `SELECT ${selection} FROM "${DATASET_ID}"` },
            },
          },
        ],
      };
    };
    getDashboardByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: makeConfig("*"),
    });
    const onSaved = vi.fn();

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        reviewedPublish: {
          dashboardConfig: makeConfig("county"),
          plan: _makeReviewedPlan(),
        },
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
          onSaved,
        },
      }),
    ).rejects.toMatchObject({
      name: "PublishPreviewStaleError",
      dashboardId: DASHBOARD_ID,
    });

    expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it.each(["county", "county, cases"])(
    "rejects changed metadata affecting the reviewed SELECT %s plan before map preparation or writes",
    async (selection) => {
      const charts: PublishChart[] = [
        {
          blockId: "cases",
          name: "Cases",
          datasetIds: [DATASET_ID],
          reads: getQueryReads(`SELECT ${selection} FROM "${DATASET_ID}"`),
        },
      ];
      const chartReads = vi
        .spyOn(DashboardSliceBuilder, "getPublishCharts")
        .mockReturnValue(charts);
      getDatasetColumnsMock.mockResolvedValue(
        DATASET_IDS.flatMap((datasetId) => {
          return ["county", "cases"].map((name) => {
            return makePublishColumn(datasetId, name);
          });
        }),
      );
      const onSaved = vi.fn();

      await expect(
        DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
          reviewedPublish: {
            dashboardConfig: DASHBOARD.config,
            plan: _makeReviewedPlan({ charts, availableColumns: ["county"] }),
          },
          publishSettings: {
            settings: makePublishSettings(),
            expectedUpdatedAt: undefined,
            onSaved,
          },
        }).finally(() => {
          chartReads.mockRestore();
        }),
      ).rejects.toMatchObject({
        name: "PublishPreviewStaleError",
        dashboardId: DASHBOARD_ID,
      });

      expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(dbUpdateMock).not.toHaveBeenCalled();
      expect(uploadDatasetMock).not.toHaveBeenCalled();
      expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
    },
  );

  it("rejects changed effective row filters before map preparation or writes", async () => {
    const plan = _makeReviewedPlan();
    plan.datasets = plan.datasets.map((dataset) => {
      return dataset.datasetId === DATASET_ID
        ? {
            ...dataset,
            rowFilters: [
              {
                kind: "enum" as const,
                columnName: "county",
                values: ["Alpine"],
              },
            ],
          }
        : dataset;
    });

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
        publishSettings: {
          settings: makePublishSettings(),
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toMatchObject({ name: "PublishPreviewStaleError" });

    expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("publishes an unchanged reviewed plan after recovering an aborted transition", async () => {
    persistedVisibilityState.snapshotTransitionKind = "publish";
    persistedVisibilityState.snapshotTransitionPriorVisibility = "draft";
    persistedVisibilityState.snapshotTransitionRevision = WINNING_REVISION;
    persistedVisibilityState.snapshotTransitionTargetVisibility = "public";
    const plan = _makeReviewedPlan();
    plan.datasets = plan.datasets.map((dataset) => {
      return {
        ...dataset,
        usedBy: ["reviewed-chart"],
      };
    });

    const dashboard = await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(dashboard.updatedAt).not.toBe(DASHBOARD.updatedAt);
    expect(dashboard.visibility).toBe("public");
    expect(deleteSnapshotGenerationMock).toHaveBeenCalledWith({
      bucket: "published",
      dashboardId: DASHBOARD_ID,
      snapshotRevision: WINNING_REVISION,
    });
    expect(savePublishSettingsMock).toHaveBeenCalledOnce();
    expect(uploadDatasetMock).toHaveBeenCalledTimes(DATASET_IDS.length);
  });

  it("accepts reviewed configuration with the same keys in a different order", async () => {
    getDashboardByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: {
        content: [],
        root: { title: "Cases", description: "Current totals" },
      },
    });

    const dashboard = await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: {
        dashboardConfig: {
          root: { description: "Current totals", title: "Cases" },
          content: [],
        },
        plan: _makeReviewedPlan(),
      },
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(dashboard.visibility).toBe("public");
    expect(uploadDatasetMock).toHaveBeenCalledTimes(DATASET_IDS.length);
  });

  it.each([
    {
      current: { content: ["one", "two"] },
      reviewed: { content: ["two", "one"] },
    },
    { current: { root: {} }, reviewed: { root: { title: undefined } } },
  ])(
    "rejects a change in configuration order or key presence (%j)",
    async ({ current, reviewed }) => {
      getDashboardByIdMock.mockResolvedValueOnce({
        ...DASHBOARD,
        config: current,
      });

      await expect(
        DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
          reviewedPublish: {
            dashboardConfig: reviewed,
            plan: _makeReviewedPlan(),
          },
          publishSettings: {
            settings: makePublishSettings(),
            expectedUpdatedAt: undefined,
          },
        }),
      ).rejects.toMatchObject({ name: "PublishPreviewStaleError" });

      expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(dbUpdateMock).not.toHaveBeenCalled();
      expect(uploadDatasetMock).not.toHaveBeenCalled();
    },
  );

  it("requires canonical UUID keys before planning a publication", async () => {
    const result = DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      publishSettings: {
        settings: {
          version: 1,
          slices: {
            ["A1B2C3D4-E5F6-4711-8ABC-DEF012345678" as Dataset.Id]: {
              mode: "all_columns",
            },
          },
        },
        expectedUpdatedAt: undefined,
      },
    });

    await expect(result).rejects.toBeInstanceOf(PublishSettingsUnreadableError);
    await expect(result).rejects.toMatchObject({ reason: "invalid" });
    expect(loadPublishMapsMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
  });
});
