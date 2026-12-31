/** Scenario builders for DashboardClient.publishSettings tests. */
import { vi } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import * as DashboardDatasetReads from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import {
  getDatasetColumnsMock,
  getDatasetsMock,
} from "./DashboardClient.transitions.fixtures";
import { DATASET_IDS } from "./dashboardTransitionConstants";
import {
  makeCsvDataset,
  makePublishColumn,
} from "./dashboardTransitionScenarios";
import type {
  PublishChart,
  PublishDatasetsPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

function _buildReorderedSettingsAndCharts({
  datasetIds,
  mode,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  mode: "queried" | "custom";
}>): { settings: PublishSettings.T; charts: PublishChart[] } {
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
  return { settings, charts };
}

function _mockReorderedDatasetFixtures(datasetIds: readonly Dataset.Id[]) {
  getDatasetsMock.mockResolvedValue(
    datasetIds.toReversed().map(makeCsvDataset),
  );
  getDatasetColumnsMock.mockResolvedValue(
    datasetIds.toReversed().flatMap((datasetId) => {
      return ["onset", "cases", "county"].map((name) => {
        return makePublishColumn(datasetId, name);
      });
    }),
  );
  return datasetIds.map((id) => {
    return {
      id,
      name: `Dataset ${id}`,
      availableColumns: ["county", "cases", "onset"],
    };
  });
}

/** Builds a publish scenario where datasets and columns arrive reordered. */
export function makeReorderedPublishScenario(mode: "queried" | "custom"): {
  plan: PublishDatasetsPlan;
  restore: () => void;
  settings: PublishSettings.T;
} {
  const datasetIds = [DATASET_IDS[0], DATASET_IDS[1]];
  const { settings, charts } = _buildReorderedSettingsAndCharts({
    datasetIds,
    mode,
  });
  const datasetReads = vi
    .spyOn(DashboardDatasetReads, "getDatasetIdsFromDashboardConfig")
    .mockReturnValue(datasetIds);
  const chartReads = vi
    .spyOn(DashboardSliceBuilder, "getPublishChartsFromDashboardConfig")
    .mockReturnValue(charts);
  const datasets = _mockReorderedDatasetFixtures(datasetIds);
  return {
    restore: () => {
      datasetReads.mockRestore();
      chartReads.mockRestore();
    },
    settings,
    plan: planPublishDatasets({
      settings,
      datasets,
      charts,
      maps: [],
      pageFilterColumns: [],
    }),
  };
}
