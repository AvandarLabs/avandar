import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { fireEvent, render, screen } from "@/test-utils";
import { CustomSliceEditor } from "./CustomSliceEditor";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PublishSliceDataset } from "../PublishSliceSection/PublishSliceSection.types";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const DATASET: PublishSliceDataset = {
  id: DATASET_ID,
  name: "Cases",
  columns: [
    createPartialDoubleForTest<DatasetColumn.T>({
      id: "col-1",
      datasetId: DATASET_ID,
      name: "county",
      dataType: "varchar",
    }),
  ],
  queriedColumns: ["county"],
  treatAsAllColumns: false,
};

describe("ColumnPicker", () => {
  it("lists a selected column that the dataset no longer has and lets the author untick it", () => {
    const onChange = vi.fn();
    render(
      <CustomSliceEditor
        dataset={DATASET}
        slice={{ mode: "custom", columns: ["county", "onset"], rowFilters: [] }}
        onChange={onChange}
      />,
    );

    const onset = screen.getByRole("checkbox", {
      name: /onset no longer in this dataset/iu,
    });
    expect(onset).toBeChecked();
    expect(screen.getAllByRole("checkbox")[0]).toBe(onset);
    fireEvent.click(onset);

    expect(onChange).toHaveBeenCalledWith({
      mode: "custom",
      columns: ["county"],
      rowFilters: [],
    });
  });

  it("matches a selected column by name regardless of case and removes every spelling", () => {
    const onChange = vi.fn();
    render(
      <CustomSliceEditor
        dataset={DATASET}
        slice={{
          mode: "custom",
          columns: ["County", "COUNTY"],
          rowFilters: [],
        }}
        onChange={onChange}
      />,
    );

    const county = screen.getByRole("checkbox", { name: /^county/iu });
    expect(county).toBeChecked();
    expect(
      screen.queryByText("no longer in this dataset"),
    ).not.toBeInTheDocument();
    fireEvent.click(county);

    expect(onChange).toHaveBeenCalledWith({
      mode: "custom",
      columns: [],
      rowFilters: [],
    });
  });
});
