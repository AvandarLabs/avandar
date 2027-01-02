/** What a rename in the columns table does to the Locations section. */
import { createServiceClient } from "@avandar/clients";
import { Model } from "@avandar/models";
import { withQueryHooks } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ALL_COLUMNS,
  DATASET_ID,
  mocks,
  OTHER_DATASET_ID,
  settle,
  STREET_COLUMN,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { fireEvent, render, screen } from "@/test-utils";
import {
  setUpSectionTest,
  tearDownSectionTest,
} from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/__tests__/DatasetLocationsSection.fixtures";
import { DatasetLocationsSection } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection";
import { DatasetMetadataList } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataList";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { ComponentProps } from "react";

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      QueryKeys: {
        getAll: () => {
          return ["LocalDatasetClient", "getAll"];
        },
      },
      useDropLocalDataset: () => {
        return [vi.fn()];
      },
    },
  };
});

// Imported here so that it is the one the fixtures above replace, as the
// components get it.
const { DatasetColumnClient } =
  await import("@/clients/datasets/DatasetColumnClient");

const saveColumn = vi.fn();
let harness: CatalogReadsTestHarness;
let streetName: string;

/** The dataset's columns as the server has them now. */
function _getColumns(): DatasetColumn.T[] {
  return ALL_COLUMNS.map((column, columnIdx) => {
    return Model.make("DatasetColumn", {
      ...column,
      id: column.id as DatasetColumn.Id,
      datasetId: column.datasetId as Dataset.Id,
      workspaceId: column.workspaceId as Workspace.Id,
      name: column.id === STREET_COLUMN.id ? streetName : column.name,
      createdAt: "",
      updatedAt: "",
      originalDataType: "varchar",
      dataType: "varchar",
      detectedDataType: "VARCHAR",
      description: undefined,
      columnIdx,
    });
  });
}

beforeEach(() => {
  harness = setUpSectionTest();
  streetName = STREET_COLUMN.name;
  mocks.getColumns.mockImplementation(async () => {
    return _getColumns();
  });
  saveColumn.mockReset().mockImplementation(async ({ data }) => {
    streetName = data.name;
  });
  // The app's own mutation hook, so the keys the table passes it are used.
  const { useUpdate } = withQueryHooks(
    { ...createServiceClient("DatasetColumnClient"), update: saveColumn },
    { mutationFns: ["update"] },
  );
  Object.assign(DatasetColumnClient, { useUpdate });
});

afterEach(tearDownSectionTest);

/** The columns table, over the list that the dataset page reads for it. */
function ColumnsTable(): JSX.Element {
  const [columns] = DatasetColumnClient.useGetAll(
    where("dataset_id", "eq", DATASET_ID),
  );
  const dataset = { id: DATASET_ID, columns, source: undefined };
  return (
    <DatasetMetadataList
      dataset={dataset as ComponentProps<typeof DatasetMetadataList>["dataset"]}
      columnCodesByName={new Map()}
    />
  );
}

describe("renaming an address column in the columns table", () => {
  it("shows the new name in the table and the Locations section", async () => {
    const otherKey = DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [OTHER_DATASET_ID]),
    );
    harness.queryClient.setQueryData(otherKey, []);
    render(
      <QueryClientProvider client={harness.queryClient}>
        <ColumnsTable />
        <DatasetLocationsSection datasetId={DATASET_ID} />
      </QueryClientProvider>,
    );
    await screen.findByText("Street address and District");
    const row = await screen.findByRole("row", { name: /Street address/ });

    fireEvent.click(within(row).getByRole("button", { name: /Edit/ }));
    fireEvent.change(within(row).getByDisplayValue("Street address"), {
      target: { value: "Home address" },
    });
    fireEvent.click(within(row).getByRole("button", { name: /Save/ }));

    expect(
      await screen.findByRole("row", { name: /Home address/ }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Home address and District"),
    ).toBeInTheDocument();
    await settle();
    expect(saveColumn).toHaveBeenCalledExactlyOnceWith({
      id: STREET_COLUMN.id,
      data: {
        description: undefined,
        dataType: "varchar",
        name: "Home address",
      },
    });
    expect(mocks.collectAddressChains).toHaveBeenLastCalledWith(
      expect.objectContaining({
        addressColumnOriginalNames: ["street_address", "district"],
      }),
    );
    expect(harness.queryClient.getQueryState(otherKey)?.isInvalidated).toBe(
      false,
    );
  });
});
