import { expect, it } from "vitest";
import { getPeriodField } from "./getPeriodField";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

const SUM: DataQuestion.T = {
  datasetId: "a",
  show: { type: "sum", columnName: "cases" },
  by: { columnName: "report_date", every: "month" },
  splitBy: "onset_date",
};
const DAYS: DataQuestion.T = {
  ...SUM,
  by: { columnName: "report_date", every: "day" },
};
const UNGROUPED: DataQuestion.T = {
  ...SUM,
  by: { columnName: "report_date" },
};
const ROWS: DataQuestion.T = { datasetId: "a", show: { type: "every_row" } };

it.each([
  ["the field it groups by day", DAYS, "report_date", "report_date"],
  ["the field it groups as it is", UNGROUPED, "report_date", "report_date"],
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

// A period of months starts and ends on the first of one, so it does not say
// which days a filter on the field kept.
it.each(["week", "month", "quarter", "year"] as const)(
  "tells no field behind a period grouped by %s",
  (every) => {
    expect(
      getPeriodField({
        form: { ...SUM, by: { columnName: "report_date", every } },
        dateColumns: new Set(["report_date"]),
      }),
    ).toBeUndefined();
  },
);
