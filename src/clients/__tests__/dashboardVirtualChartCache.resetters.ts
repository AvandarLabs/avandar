/** Default reads and writes behind the virtual chart publication mocks. */
import { virtualChartCacheMocks } from "@/clients/__tests__/dashboardVirtualChartCache.mocks";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

type FilterShape = {
  where?: {
    id?: { in?: readonly string[] };
    dataset_id?: { in?: readonly string[]; eq?: string };
  };
};

function _resetVirtualDatasetMocks(
  sqlById: ReadonlyMap<Dataset.Id, string>,
): void {
  const chartMocks = virtualChartCacheMocks;
  chartMocks.virtualDatasets.mockImplementation(
    async (filters?: FilterShape) => {
      return [...sqlById]
        .filter(([id]) => {
          return (
            !filters?.where?.dataset_id?.in ||
            filters.where.dataset_id.in.includes(id)
          );
        })
        .map(([datasetId, rawSql]) => {
          return { datasetId, rawSql };
        });
    },
  );
  chartMocks.virtualDataset.mockImplementation(async (filters: FilterShape) => {
    const datasetId = filters.where?.dataset_id?.eq as Dataset.Id;
    return { datasetId, rawSql: sqlById.get(datasetId) };
  });
}

/** Answers dataset, column and virtual definition reads. */
export function _resetDatasetAndVirtualMocks({
  allDatasets,
  allColumns,
  sqlById,
}: Readonly<{
  allDatasets: readonly Dataset.T[];
  allColumns: readonly DatasetColumn.T[];
  sqlById: ReadonlyMap<Dataset.Id, string>;
}>): void {
  const chartMocks = virtualChartCacheMocks;
  chartMocks.datasets.mockImplementation(async (filters?: FilterShape) => {
    const sources = filters?.where?.dataset_id?.in;
    return sources
      ? sources.map((datasetId) => {
          return { datasetId };
        })
      : allDatasets.filter(({ id }) => {
          return !filters?.where?.id?.in || filters.where.id.in.includes(id);
        });
  });
  chartMocks.columns.mockImplementation(async (filters?: FilterShape) => {
    return allColumns.filter((column) => {
      return (
        !filters?.where?.dataset_id?.in ||
        filters.where.dataset_id.in.includes(column.datasetId)
      );
    });
  });
  _resetVirtualDatasetMocks(sqlById);
}

/** Lets a publish transition claim, commit and save. */
export function _resetPublishTransitionMocks(
  claim: (current: Dashboard.T) => Dashboard.T,
): void {
  const chartMocks = virtualChartCacheMocks;
  chartMocks.claim.mockImplementation(
    async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      return claim(current);
    },
  );
  chartMocks.commit.mockImplementation(
    async ({
      dashboard: current,
      updateModel,
    }: {
      dashboard: Dashboard.T;
      updateModel: Partial<Dashboard.T>;
    }) => {
      return { ...current, ...updateModel };
    },
  );
  chartMocks.save.mockImplementation(async (options) => {
    return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
  });
}
