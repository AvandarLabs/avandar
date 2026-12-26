/** Publish settings validation, persistence, and snapshot ordering. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { PublishSettingsConflictError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsConflictError";
import { PublishSettingsUnreadableError } from "@/clients/dashboards/PublishSettingsClient/PublishSettingsUnreadableError";

const { WorkspaceQuerySession } =
  await import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
import {
  DashboardClient,
  dbThrowOnErrorMock,
  dbUpdateMock,
  deleteSnapshotGenerationMock,
  getDashboardByIdMock,
  getDatasetColumnsMock,
  getDatasetsMock,
  getPublishSettingsMock,
  loadPublishMapsMock,
  operationLog,
  persistedSettingsState,
  persistedVisibilityState,
  prepareMapSnapshotsMock,
  savePublishSettingsMock,
  uploadDatasetMock,
  uploadMapSnapshotsMock,
} from "./DashboardClient.transitions.fixtures";
import {
  DASHBOARD_ID,
  DASHBOARD,
  DATASET_IDS,
  PREVIOUS_REVISION,
  SNAPSHOT_REVISION,
  WORKSPACE_ID,
  WINNING_REVISION,
} from "./dashboardTransitionConstants";
import {
  makeCsvDataset,
  makePublishColumn,
  makePublishSettings,
  setUpDashboardTransitionMocks,
} from "./dashboardTransitionScenarios";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { PublishChart } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";

const DATASET_ID = DATASET_IDS[1];
const SETTINGS: PublishSettings.T = {
  ...makePublishSettings(),
  slices: {
    ...makePublishSettings().slices,
    [DATASET_ID]: {
      mode: "custom",
      columns: ["county", "cases"],
      rowFilters: [
        { kind: "range_date", columnName: "onset", start: "2026-01-01" },
      ],
    },
  },
};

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
        availableColumns: options.availableColumns ?? ["county", "cases", "onset"],
      };
    }),
    charts: options.charts ?? [],
    maps: [],
    pageFilterColumns: [],
  });
}

describe("DashboardClient publish settings", () => {
  it("rejects a changed dashboard before map preparation or writes", async () => {
    const makeConfig = (selection: string) => {
      return {
        content: [{ type: "DataViz", props: { id: "cases", nlQuery: { rawSql: `SELECT ${selection} FROM "${DATASET_ID}"` } } }],
      };
    };
    getDashboardByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: makeConfig("*"),
    });
    const onSaved = vi.fn();

    await expect(DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: { dashboardConfig: makeConfig("county"), plan: _makeReviewedPlan() },
      publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined, onSaved },
    })).rejects.toMatchObject({ name: "PublishPreviewStaleError", dashboardId: DASHBOARD_ID });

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
      const charts: PublishChart[] = [{
        blockId: "cases",
        name: "Cases",
        datasetIds: [DATASET_ID],
        reads: getQueryReads(`SELECT ${selection} FROM "${DATASET_ID}"`),
      }];
      const chartReads = vi.spyOn(DashboardSliceBuilder, "getPublishCharts").mockReturnValue(charts);
      getDatasetColumnsMock.mockResolvedValue(DATASET_IDS.flatMap((datasetId) => {
        return ["county", "cases"].map((name) => makePublishColumn(datasetId, name));
      }));
      const onSaved = vi.fn();

      await expect(DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        reviewedPublish: { dashboardConfig: DASHBOARD.config, plan: _makeReviewedPlan({ charts, availableColumns: ["county"] }) },
        publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined, onSaved },
      }).finally(() => { chartReads.mockRestore(); })).rejects.toMatchObject({ name: "PublishPreviewStaleError", dashboardId: DASHBOARD_ID });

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
        ? { ...dataset, rowFilters: [{ kind: "enum" as const, columnName: "county", values: ["Alpine"] }] }
        : dataset;
    });

    await expect(DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
      publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined },
    })).rejects.toMatchObject({ name: "PublishPreviewStaleError" });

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
    plan.datasets = plan.datasets.map((dataset) => ({ ...dataset, usedBy: ["reviewed-chart"] }));

    const dashboard = await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: { dashboardConfig: DASHBOARD.config, plan },
      publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined },
    });

    expect(dashboard.updatedAt).not.toBe(DASHBOARD.updatedAt);
    expect(dashboard.visibility).toBe("public");
    expect(deleteSnapshotGenerationMock).toHaveBeenCalledWith({
      bucket: "published", dashboardId: DASHBOARD_ID, snapshotRevision: WINNING_REVISION,
    });
    expect(savePublishSettingsMock).toHaveBeenCalledOnce();
    expect(uploadDatasetMock).toHaveBeenCalledTimes(DATASET_IDS.length);
  });

  it("accepts reviewed configuration with the same keys in a different order", async () => {
    getDashboardByIdMock.mockResolvedValueOnce({
      ...DASHBOARD,
      config: { content: [], root: { title: "Cases", description: "Current totals" } },
    });

    const dashboard = await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: {
        dashboardConfig: { root: { description: "Current totals", title: "Cases" }, content: [] },
        plan: _makeReviewedPlan(),
      },
      publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined },
    });

    expect(dashboard.visibility).toBe("public");
    expect(uploadDatasetMock).toHaveBeenCalledTimes(DATASET_IDS.length);
  });

  it.each([
    { current: { content: ["one", "two"] }, reviewed: { content: ["two", "one"] } },
    { current: { root: {} }, reviewed: { root: { title: undefined } } },
  ])("rejects a change in configuration order or key presence (%j)", async ({ current, reviewed }) => {
    getDashboardByIdMock.mockResolvedValueOnce({ ...DASHBOARD, config: current });

    await expect(DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      reviewedPublish: { dashboardConfig: reviewed, plan: _makeReviewedPlan() },
      publishSettings: { settings: makePublishSettings(), expectedUpdatedAt: undefined },
    })).rejects.toMatchObject({ name: "PublishPreviewStaleError" });

    expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("requires canonical UUID keys before planning a publication", async () => {
    const result = DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      publishSettings: {
        settings: {
          version: 1,
          slices: { "A1B2C3D4-E5F6-4711-8ABC-DEF012345678": { mode: "all_columns" } },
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

  it("saves dialog choices after validation and map preparation, before the claim and uploads", async () => {
    loadPublishMapsMock.mockImplementationOnce(async () => {
      operationLog.push("readMaps");
      return [];
    });
    prepareMapSnapshotsMock.mockImplementationOnce(async () => {
      operationLog.push("prepareMaps");
      return [];
    });
    const onSaved = vi.fn(() => {
      operationLog.push("onSaved");
    });

    await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      publishSettings: {
        settings: SETTINGS,
        expectedUpdatedAt: "2026-01-01T00:00:00Z",
        onSaved,
      },
    });

    expect(operationLog).toEqual([
      "validate",
      "readMaps",
      "prepareMaps",
      "saveSettings",
      "onSaved",
      "update:undefined",
      ...DATASET_IDS.map(() => {
        return "upload:published";
      }),
      "reconcile:published",
      "update:public",
    ]);
    expect(savePublishSettingsMock).toHaveBeenCalledWith({
      dashboardId: DASHBOARD_ID,
      settings: SETTINGS,
      expectedUpdatedAt: "2026-01-01T00:00:00Z",
    });
    expect(onSaved).toHaveBeenCalledExactlyOnceWith({
      settings: SETTINGS,
      updatedAt: "2026-08-14T00:00:02.000Z",
    });
    expect(getPublishSettingsMock).not.toHaveBeenCalled();
    dbUpdateMock.mock.calls.forEach(([update]) => {
      expect(update).not.toHaveProperty("config");
    });
  });

  it.each(["draft", "public"] as const)(
    "uses stored columns and row filters when publishing from %s",
    async (visibility) => {
      persistedVisibilityState.current = visibility;
      persistedVisibilityState.snapshotRevision =
        visibility === "public" ? PREVIOUS_REVISION : undefined;
      persistedSettingsState.current = {
        settings: SETTINGS,
        updatedAt: "2026-01-01T00:00:00Z",
      };
      getDatasetsMock.mockResolvedValue(DATASET_IDS.map(makeCsvDataset));

      await DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
      });

      expect(getPublishSettingsMock).toHaveBeenCalledExactlyOnceWith({
        dashboardId: DASHBOARD_ID,
      });
      expect(WorkspaceQuerySession.runQuery).toHaveBeenCalledExactlyOnceWith({
        rawSql: `SELECT _ava_slice."county", _ava_slice."cases" FROM (SELECT * FROM "${DATASET_ID}") AS _ava_slice WHERE (_ava_slice."onset" >= '2026-01-01')`,
        workspaceId: WORKSPACE_ID,
        returnType: "parquet",
      });
      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(persistedVisibilityState.snapshotRevision).toBe(SNAPSHOT_REVISION);
    },
  );

  it("reports a missing restricted column before saving, claiming, or uploading", async () => {
    const settings: PublishSettings.T = {
      version: 1,
      slices: {
        [DATASET_ID]: {
          mode: "custom",
          columns: ["unavailable"],
          rowFilters: [],
        },
      },
    };

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        publishSettings: { settings, expectedUpdatedAt: undefined },
      }),
    ).rejects.toMatchObject({
      name: "PublishBlockedError",
      blockers: [
        {
          kind: "missing_columns",
          datasetId: DATASET_ID,
          datasetName: `Dataset ${DATASET_ID}`,
          columnNames: ["unavailable"],
        },
      ],
    });

    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(prepareMapSnapshotsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(uploadMapSnapshotsMock).not.toHaveBeenCalled();
  });

  it("reports a public map reading a held-back column before writing", async () => {
    loadPublishMapsMock.mockResolvedValueOnce([
      {
        mapId: "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id,
        name: "Coverage",
        reads: [
          {
            datasetId: DATASET_ID,
            datasetName: "Cases",
            columnNames: ["onset"],
          },
        ],
      },
    ]);

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        publishSettings: {
          settings: {
            version: 1,
            slices: {
              [DATASET_ID]: {
                mode: "custom",
                columns: ["county"],
                rowFilters: [],
              },
            },
          },
          expectedUpdatedAt: undefined,
        },
      }),
    ).rejects.toMatchObject({
      name: "PublishBlockedError",
      blockers: [
        {
          kind: "map_shows_held_back_data",
          datasetId: DATASET_ID,
          datasetName: "Cases",
          mapName: "Coverage",
          reason: "columns",
          columnNames: ["onset"],
        },
      ],
    });

    expect(savePublishSettingsMock).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
  });

  it("publishes limited datasets to the workspace with no public map dependencies", async () => {
    await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "workspace",
      publishSettings: { settings: SETTINGS, expectedUpdatedAt: undefined },
    });

    expect(loadPublishMapsMock).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "workspace" }),
    );
    expect(persistedVisibilityState.current).toBe("workspace");
    expect(uploadDatasetMock).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "published-private" }),
    );
  });

  it("does not read map dependencies without custom limits", async () => {
    await DashboardClient.publishDashboard({
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      publishSettings: {
        settings: makePublishSettings(),
        expectedUpdatedAt: undefined,
      },
    });

    expect(loadPublishMapsMock).not.toHaveBeenCalled();
    expect(persistedVisibilityState.current).toBe("public");
  });

  it("returns a settings conflict before claiming and without notifying a save", async () => {
    const error = new PublishSettingsConflictError(DASHBOARD_ID);
    savePublishSettingsMock.mockRejectedValueOnce(error);
    const onSaved = vi.fn();

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        publishSettings: {
          settings: SETTINGS,
          expectedUpdatedAt: "stale",
          onSaved,
        },
      }),
    ).rejects.toBe(error);

    expect(onSaved).not.toHaveBeenCalled();
    expect(dbUpdateMock).not.toHaveBeenCalled();
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(persistedSettingsState.current.settings).toEqual(
      makePublishSettings(),
    );
  });

  it.each(["newer_version", "invalid"] as const)(
    "stops before the claim when stored settings are %s",
    async (reason) => {
      const error = new PublishSettingsUnreadableError(reason);
      getPublishSettingsMock.mockRejectedValueOnce(error);

      await expect(
        DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
        }),
      ).rejects.toBe(error);

      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(dbUpdateMock).not.toHaveBeenCalled();
      expect(uploadDatasetMock).not.toHaveBeenCalled();
    },
  );

  it.each(["settings", "datasets", "columns", "maps"] as const)(
    "stops before the claim when the %s lookup fails",
    async (lookup) => {
      const error = new Error("Lookup unavailable");
      const mocks = {
        settings: getPublishSettingsMock,
        datasets: getDatasetsMock,
        columns: getDatasetColumnsMock,
        maps: loadPublishMapsMock,
      };
      persistedSettingsState.current = {
        settings: SETTINGS,
        updatedAt: undefined,
      };
      mocks[lookup].mockRejectedValueOnce(error);

      await expect(
        DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
        }),
      ).rejects.toBe(error);

      expect(savePublishSettingsMock).not.toHaveBeenCalled();
      expect(dbUpdateMock).not.toHaveBeenCalled();
      expect(uploadDatasetMock).not.toHaveBeenCalled();
    },
  );

  it("returns the saved version before an upload failure while retaining the prior publication", async () => {
    persistedVisibilityState.current = "public";
    persistedVisibilityState.snapshotRevision = PREVIOUS_REVISION;
    uploadDatasetMock.mockRejectedValueOnce(new Error("Upload unavailable"));
    const onSaved = vi.fn();

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        publishSettings: {
          settings: SETTINGS,
          expectedUpdatedAt: undefined,
          onSaved,
        },
      }),
    ).rejects.toThrow("Upload unavailable");

    expect(onSaved).toHaveBeenCalledExactlyOnceWith({
      settings: SETTINGS,
      updatedAt: "2026-08-14T00:00:02.000Z",
    });
    expect(onSaved.mock.invocationCallOrder[0]).toBeLessThan(
      uploadDatasetMock.mock.invocationCallOrder[0] ?? 0,
    );
    expect(persistedSettingsState.current).toEqual({
      settings: SETTINGS,
      updatedAt: "2026-08-14T00:00:02.000Z",
    });
    expect(persistedVisibilityState.current).toBe("public");
    expect(persistedVisibilityState.snapshotRevision).toBe(PREVIOUS_REVISION);
    expect(persistedVisibilityState.snapshotTransitionKind).toBeUndefined();
    expect(deleteSnapshotGenerationMock).toHaveBeenCalledExactlyOnceWith({
      bucket: "published",
      dashboardId: DASHBOARD_ID,
      snapshotRevision: SNAPSHOT_REVISION,
    });
  });

  it("retains saved settings when another publisher owns the claim", async () => {
    dbThrowOnErrorMock.mockResolvedValueOnce({ data: [] });
    const onSaved = vi.fn();

    await expect(
      DashboardClient.publishDashboard({
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        publishSettings: {
          settings: SETTINGS,
          expectedUpdatedAt: undefined,
          onSaved,
        },
      }),
    ).rejects.toThrow("transition could start");

    expect(onSaved).toHaveBeenCalledOnce();
    expect(persistedSettingsState.current.settings).toEqual(SETTINGS);
    expect(uploadDatasetMock).not.toHaveBeenCalled();
    expect(deleteSnapshotGenerationMock).not.toHaveBeenCalled();
  });
});
