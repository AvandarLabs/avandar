import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

/**
 * The dataset field that a chart's period of dates is read from, or undefined
 * when it cannot be told, as for a query written by hand.
 */
export function getPeriodField({
  form,
  dateColumns,
}: Readonly<{
  /** The question that made the chart's query, if one did. */
  form: DataQuestion.T | undefined;
  /** The result's date columns. The period is read from the first. */
  dateColumns: ReadonlySet<string>;
}>): { datasetId: string; columnName: string } | undefined {
  const column: string | undefined = dateColumns.values().next().value;
  if (!form || column === undefined) {
    return undefined;
  }
  const names = DataQuestion.getResultColumnNames(form);
  const columnName =
    form.show.type === "every_row"
      ? column
      : column === names.group
        ? form.by?.columnName
        : column === names.split
          ? form.splitBy
          : undefined;
  return columnName === undefined
    ? undefined
    : { datasetId: form.datasetId, columnName };
}
