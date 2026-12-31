import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

/**
 * The dataset field that a chart's period of dates is read from day by day, or
 * undefined when it cannot be told, as for a query written by hand. A period of
 * weeks, months, quarters or years does not say which days it holds, so it has
 * no such field either.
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
  const every = form.by?.every;
  const groupedField =
    every === undefined || every === "day" ? form.by?.columnName : undefined;
  const columnName =
    form.show.type === "every_row"
      ? column
      : column === names.group
        ? groupedField
        : column === names.split
          ? form.splitBy
          : undefined;
  return columnName === undefined
    ? undefined
    : { datasetId: form.datasetId, columnName };
}
