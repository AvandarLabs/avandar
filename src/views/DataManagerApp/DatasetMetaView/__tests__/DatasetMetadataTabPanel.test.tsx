import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { render, screen } from "@/test-utils";
import { DatasetMetadataTabPanel } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataTabPanel";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";

vi.mock(
  "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection",
  () => {
    return {
      DatasetLocationsSection: ({ datasetId }: { datasetId: string }) => {
        return <section aria-label="Locations">{datasetId}</section>;
      },
    };
  },
);

vi.mock("@/components/DatasetPreviewSection/DatasetPreviewSection", () => {
  return {
    DatasetPreviewSection: () => {
      return <section aria-label="Preview" />;
    },
  };
});

vi.mock("@/views/DataManagerApp/DatasetMetaView/DatasetMetadataList", () => {
  return {
    DatasetMetadataList: () => {
      return <section aria-label="Columns" />;
    },
  };
});

const DATASET_ID = uuid<Dataset.Id>();

/** Shows the tab of a dataset from this kind of source. */
function _renderPanel(sourceType: Dataset.T["sourceType"]): void {
  render(
    <DatasetMetadataTabPanel
      data={createPartialDoubleForTest<DatasetMetaData>({
        datasetWithColumnsAndSource: createPartialDoubleForTest<
          DatasetMetaData["datasetWithColumnsAndSource"]
        >({ id: DATASET_ID, sourceType }),
        columnsSectionMeta: undefined,
        columnCodes: createPartialDoubleForTest<DatasetMetaData["columnCodes"]>(
          { byColumnName: undefined },
        ),
        datasetColumnNames: [],
        previewData: undefined,
        dateColumnNames: new Set<string>(),
        isLoadingPreviewData: false,
        isUpdatePending: false,
      })}
      descriptionField={{ description: "", onChange: vi.fn(), onSave: vi.fn() }}
    />,
  );
}

function _getSectionLabels(): Array<string | null> {
  return screen.getAllByRole("region").map((section) => {
    return section.getAttribute("aria-label");
  });
}

describe("DatasetMetadataTabPanel", () => {
  it.each(["csv_file", "google_sheets"] as const)(
    "shows the locations of a %s dataset between its columns and its preview",
    (sourceType) => {
      _renderPanel(sourceType);

      expect(_getSectionLabels()).toEqual(["Columns", "Locations", "Preview"]);
      expect(screen.getByLabelText("Locations")).toHaveTextContent(DATASET_ID);
    },
  );

  it("shows no locations for a dataset built from other datasets", () => {
    _renderPanel("virtual");

    expect(_getSectionLabels()).toEqual(["Columns", "Preview"]);
  });
});
