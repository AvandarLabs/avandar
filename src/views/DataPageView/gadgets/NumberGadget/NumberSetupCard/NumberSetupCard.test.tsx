import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { NumberSetupCard } from "./NumberSetupCard";

vi.mock("../../GadgetSetup/useSetupDatasets", () => {
  return {
    useSetupDatasets: () => {
      return [
        {
          id: "a",
          name: "Cases",
          columns: [{ name: "cases", dataType: "bigint" }],
        },
      ];
    },
  };
});
vi.mock("../../GadgetSetup/DatasetSelect", () => {
  return {
    DatasetSelect: () => {
      return null;
    },
  };
});
vi.mock("../../GadgetSetup/usePageDatasetIds", () => {
  return {
    usePageDatasetIds: () => {
      return ["a"];
    },
  };
});
vi.mock("../../GadgetSetup/AskInWords", () => {
  return {
    AskInWords: () => {
      return null;
    },
  };
});
it("preselects page data and creates an ungrouped average", () => {
  const onChange = vi.fn();
  const onAdded = vi.fn();
  render(<NumberSetupCard onChange={onChange} onAdded={onAdded} />);
  expect(screen.getByText("Which number?")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Average cases" }));
  expect(onChange).toHaveBeenCalledWith(
    expect.objectContaining({
      valueColumn: "cases",
      query: expect.objectContaining({
        form: { datasetId: "a", show: { type: "avg", columnName: "cases" } },
      }),
    }),
  );
  expect(onAdded).toHaveBeenCalledWith("Average cases added");
});
