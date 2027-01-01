import { uuid } from "$/lib/uuid";
import { createVirtualDatasetReads } from "./createVirtualDatasetReads";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetFilterShape } from "./createVirtualDatasetReads";
import type { virtualChartCacheMocks } from "./dataPageVirtualChartCache.mocks";
import type {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";

function _resetDatasetAndVirtualMocks({
  allDatasets,
  allColumns,
  sqlById,
  chartMocks,
}: Readonly<{
  allDatasets: readonly Dataset.T[];
  allColumns: readonly DatasetColumn.T[];
  sqlById: ReadonlyMap<Dataset.Id, string>;
  chartMocks: typeof virtualChartCacheMocks;
}>): void {
  chartMocks.datasets.mockImplementation(
    async (filters?: DatasetFilterShape) => {
      const sources = filters?.where?.dataset_id?.in;
      return sources
        ? sources.map((datasetId) => {
            return { datasetId };
          })
        : allDatasets.filter(({ id }) => {
            return !filters?.where?.id?.in || filters.where.id.in.includes(id);
          });
    },
  );
  chartMocks.columns.mockImplementation(
    async (filters?: DatasetFilterShape) => {
      return allColumns.filter((column) => {
        return (
          !filters?.where?.dataset_id?.in ||
          filters.where.dataset_id.in.includes(column.datasetId)
        );
      });
    },
  );
  const virtualReads = createVirtualDatasetReads(sqlById);
  chartMocks.virtualDatasets.mockImplementation(virtualReads.getAll);
  chartMocks.virtualDataset.mockImplementation(virtualReads.getOne);
}

type ResetVirtualChartCacheMocksOptions = {
  allDatasets: readonly Dataset.T[];
  allColumns: readonly DatasetColumn.T[];
  sqlById: ReadonlyMap<Dataset.Id, string>;
  concept: ReturnType<typeof createConceptPublicationFixture>;
  conceptId: string;
  root: ReturnType<typeof createMapPublicationFixture>;
  rootDataset: Dataset.T;
  claim: (current: DataPage.T) => DataPage.T;
};

function _resetPublishTransitionMocks({
  claim,
  chartMocks,
}: Readonly<{
  claim: (current: DataPage.T) => DataPage.T;
  chartMocks: typeof virtualChartCacheMocks;
}>): void {
  chartMocks.claim.mockImplementation(
    async ({ dataPage: current }: { dataPage: DataPage.T }) => {
      return claim(current);
    },
  );
  chartMocks.commit.mockImplementation(
    async ({
      dataPage: current,
      updateModel,
    }: {
      dataPage: DataPage.T;
      updateModel: Partial<DataPage.T>;
    }) => {
      return { ...current, ...updateModel };
    },
  );
  chartMocks.save.mockImplementation(async (options) => {
    return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
  });
}

/** Resets all virtual chart cache publication mocks for one test run. */
export function resetVirtualChartCacheMocks(
  options: Readonly<
    ResetVirtualChartCacheMocksOptions & {
      chartMocks: typeof virtualChartCacheMocks;
    }
  >,
): void {
  const { concept, conceptId, root, rootDataset, chartMocks } = options;
  chartMocks.online = true;
  _resetDatasetAndVirtualMocks(options);
  _resetPublishTransitionMocks({ claim: options.claim, chartMocks });
  chartMocks.dictionaryBindings.mockResolvedValue([]);
  chartMocks.dictionaryCodeLists.mockResolvedValue([]);
  chartMocks.attributes.mockResolvedValue(
    concept.conceptAttributes.map((attribute) => {
      return { ...attribute, isIdentifier: attribute.name === "lat" };
    }),
  );
  chartMocks.mappings.mockResolvedValue(concept.datasetColumnMappings);
  chartMocks.resolvedMappings.mockResolvedValue(concept.datasetColumnMappings);
  chartMocks.concepts.mockResolvedValue([{ id: conceptId }]);
  chartMocks.individuals.mockResolvedValue([
    { id: uuid(), externalId: "40.0", statusId: "active" },
  ]);
  chartMocks.statuses.mockResolvedValue([{ id: "active", name: "Active" }]);
  chartMocks.session.mockResolvedValue({ user: { id: root.dataset.ownerId } });
  chartMocks.workspaces.mockResolvedValue([{ id: root.dataset.workspaceId }]);
  chartMocks.map.mockResolvedValue({
    ...root.map,
    config: {
      ...root.map.config,
      layers: [
        {
          ...root.layer,
          source: { ...root.layer.source, dataSource: rootDataset },
        },
      ],
    },
  });
}
