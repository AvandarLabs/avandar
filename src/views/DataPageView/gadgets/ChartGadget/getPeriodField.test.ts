import { expect, it } from "vitest";
import { getPeriodField } from "./getPeriodField";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

const SUM: DataQuestion.T = {
  datasetId: "a",
  show: { type: "sum", columnName: "cases" },
  by: { columnName: "report_date", every: "month" },
  splitBy: "onset_date",
};
const ROWS: DataQuestion.T = { datasetId: "a", show: { type: "every_row" } };

it.each([
  ["the field it groups by", SUM, "report_date", "report_date"],
  ["the field it splits by", SUM, "onset_date", "onset_date"],
  ["a column of every row", ROWS, "day", "day"],
  ["a value it computes", SUM, "cases", undefined],
  ["a query written by hand", undefined, "day", undefined],
  ["no date column", SUM, undefined, undefined],
])("tells the field behind %s", (_, form, column, field) => {
  expect(
    getPeriodField({
      form,
      dateColumns: new Set(column === undefined ? [] : [column]),
    }),
  ).toEqual(
    field === undefined ? undefined : { datasetId: "a", columnName: field },
  );
});
