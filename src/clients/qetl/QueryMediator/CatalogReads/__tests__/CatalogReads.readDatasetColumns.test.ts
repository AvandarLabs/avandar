/**
 * Unit tests for the columns `CatalogReads.readDatasetColumns` answers with
 * when datasets that were only read apart are read together and that read
 * fails.
 */

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  makeLocatedColumnsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const SECOND_ID = "22222222-2222-4222-8222-222222222202" as Dataset.Id;
const THIRD_ID = "22222222-2222-4222-8222-222222222203" as Dataset.Id;

let harness: CatalogReadsTestHarness;
const getColumnsMock = vi.fn<() => Promise<DatasetColumn.T[]>>();

/** Columns whose street column has this name, to tell reads apart. */
function _makeColumns({
  datasetId,
  name,
}: {
  datasetId: Dataset.Id;
  name: string;
}): DatasetColumn.T[] {
  return makeLocatedColumnsForTest({ datasetId, street: { name } });
}

/** Reads these datasets in one request, answered at `readAt`. */
async function _readAt(
  options: Readonly<{
    columns: readonly DatasetColumn.T[];
    datasetIds: readonly Dataset.Id[];
    readAt: number;
  }>,
): Promise<void> {
  vi.spyOn(Date, "now").mockReturnValue(options.readAt);
  getColumnsMock.mockResolvedValueOnce([...options.columns]);
  await CatalogReads.readDatasetColumns(options.datasetIds);
}

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
  getColumnsMock.mockReset();
  getColumnsMock.mockRejectedValue(new Error("The catalog is unreachable"));
  CatalogReads.setDependenciesForTest({ getDatasetColumns: getColumnsMock });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

it("answers a failed joint read with the columns of each separate read", async () => {
  const first = _makeColumns({ datasetId: LOCATED_DATASET_ID, name: "street" });
  const second = _makeColumns({ datasetId: SECOND_ID, name: "avenue" });
  await _readAt({
    columns: first,
    datasetIds: [LOCATED_DATASET_ID],
    readAt: 1000,
  });
  await _readAt({ columns: second, datasetIds: [SECOND_ID], readAt: 2000 });

  expect(
    await CatalogReads.readDatasetColumns([LOCATED_DATASET_ID, SECOND_ID]),
  ).toEqual([...first, ...second]);
});

it("answers nothing when one of the datasets was never read", async () => {
  await _readAt({
    columns: _makeColumns({ datasetId: LOCATED_DATASET_ID, name: "street" }),
    datasetIds: [LOCATED_DATASET_ID],
    readAt: 1000,
  });

  expect(
    await CatalogReads.readDatasetColumns([LOCATED_DATASET_ID, SECOND_ID]),
  ).toBeUndefined();
});

it.each([
  ["a later joint read", 1000, 2000, "joint street"],
  ["a later read of its own", 2000, 1000, "own street"],
])(
  "answers with a dataset's columns from %s",
  async (_newest, ownReadAt, jointReadAt, expectedName) => {
    const second = _makeColumns({ datasetId: SECOND_ID, name: "avenue" });
    await _readAt({
      columns: _makeColumns({
        datasetId: LOCATED_DATASET_ID,
        name: "own street",
      }),
      datasetIds: [LOCATED_DATASET_ID],
      readAt: ownReadAt,
    });
    await _readAt({
      columns: [
        ..._makeColumns({
          datasetId: LOCATED_DATASET_ID,
          name: "joint street",
        }),
        ...second,
      ],
      datasetIds: [LOCATED_DATASET_ID, SECOND_ID],
      readAt: jointReadAt,
    });
    const third = _makeColumns({ datasetId: THIRD_ID, name: "road" });
    await _readAt({ columns: third, datasetIds: [THIRD_ID], readAt: 3000 });

    expect(
      await CatalogReads.readDatasetColumns([LOCATED_DATASET_ID, THIRD_ID]),
    ).toEqual([
      ..._makeColumns({ datasetId: LOCATED_DATASET_ID, name: expectedName }),
      ...third,
    ]);
  },
);
