import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";

/** Creates ungrouped suggestions for a headline number. */
export function numberSuggestions(
  datasetId: string,
  columns: ReadonlyArray<{
    name: string;
    dataType: AvaDataType.T;
    detectedDataType?: string;
  }>,
): DataQuestion.T[] {
  const numeric = columns.find((column) => {
    return (
      column.detectedDataType !== "LIST" &&
      AvaDataType.isNumeric(column.dataType) &&
      !/(?:id|code|fips|zip|year|lat|lng|latitude|longitude)$/i.test(
        column.name,
      )
    );
  });
  return [
    { datasetId, show: { type: "rows" } },
    ...(numeric
      ? [
          {
            datasetId,
            show: { type: "sum" as const, columnName: numeric.name },
          },
          {
            datasetId,
            show: { type: "avg" as const, columnName: numeric.name },
          },
        ]
      : []),
  ];
}
/** Replaces a number's question and its result column together. */
export function applyNumberQuestion(
  settings: NumberGadgetSettings,
  question: DataQuestion.T,
): NumberGadgetSettings {
  const { by: _by, splitBy: _splitBy, order: _order, ...form } = question;
  return {
    ...settings,
    query: { sql: DataQuestion.toSql(form), form },
    valueColumn: DataQuestion.getResultColumnNames(form).value,
  };
}
