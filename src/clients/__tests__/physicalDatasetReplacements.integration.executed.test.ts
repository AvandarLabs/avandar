/** Physical dataset replacements require their source columns. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import { createVirtualConceptNativeClient } from "./createVirtualConceptNativeClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";

const { loadParquet } = vi.hoisted(() => {
  return { loadParquet: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadParquet } };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: {} };
});

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch",
  () => {
    return { createRegistryForFetch: vi.fn() };
  },
);

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;

afterEach(() => {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
});

async function _loadPhysicalRelation(
  options: Readonly<{
    columns: readonly string[] | "all";
    parquetBlob: Blob;
  }>,
): Promise<void> {
  await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [DATASET_ID],
    operation: async (datasetDuckDbLease) => {
      await RelationLoading.loadRelationBytes({
        datasetDuckDbLease,
        principalKey: "w:workspace:user",
        relationCache: createInMemoryRelationCache(),
        relations: [
          { ...options, datasetId: DATASET_ID, staleAt: undefined },
        ],
        relationsToStore: [],
        columnReplacements: {
          replacementsByDatasetId: {
            [DATASET_ID]: [
              {
                originalName: "raw_amount",
                alias: "amount",
                dataType: "BIGINT",
              },
            ],
          },
          projectionKeyByDatasetId: { [DATASET_ID]: "amount" },
        },
      });
    },
  });
}

it.each([
  { selection: "all", columns: "all" },
  { selection: "selected", columns: ["amount"] },
] as const)(
  "requires the physical source column when loading $selection columns",
  async ({ columns }) => {
    const directory = await mkdtemp(join(tmpdir(), "physical-replacements-"));
    try {
      await withDuckDb(async (connection) => {
        const { client, parquet } = createVirtualConceptNativeClient({
          connection,
          directory,
        });
        loadParquet.mockImplementation((options: DuckDbLoadParquetOptions) => {
          return loadParquetIntoDuckDb({
            ...options,
            client,
            datasetDuckDbLease: options.datasetDuckDbLease!,
          });
        });
        const parquetBlob = await parquet("SELECT '7' AS amount");
        await expect(
          _loadPhysicalRelation({ columns, parquetBlob }),
        ).rejects.toThrow('Column "raw_amount" in EXCLUDE list not found');
        expect(
          QueryableRelationColumns.getColumns(DATASET_ID),
        ).toBeUndefined();
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
);
