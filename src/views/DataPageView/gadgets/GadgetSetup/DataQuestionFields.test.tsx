/** Tests how editing grouping fields shapes a plain-words question. */
import { expect, it, vi } from "vitest";
import { render, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import { DataQuestionFields } from "./DataQuestionFields";

it("offers date buckets when grouping by a date", () => {
  const onChange = vi.fn();
  render(<DataQuestionFields question={{ datasetId: "a", show: { type: "rows" }, by: { columnName: "county" }, order: "largest" }} columns={[{ name: "county", dataType: "varchar" }, { name: "date", dataType: "date" }]} onChange={onChange} />);
  pickMantineSelectOption("By", "date");
  expect(onChange).toHaveBeenCalledWith({ datasetId: "a", show: { type: "rows" }, by: { columnName: "date", every: "month" } });
  expect(screen.queryByText("Every")).toBeNull();
});
