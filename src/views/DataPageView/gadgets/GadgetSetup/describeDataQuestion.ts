import { t } from "@lingui/core/macro";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

/** Labels suggested answers with the dataset's own column names. */
export function describeDataQuestion(question: DataQuestion.T): string {
  const { show, by, order } = question;
  if (show.type === "every_row") {
    return t`Every row, as a table`;
  }
  const name = show.type === "rows" ? t`How many rows` : show.columnName;
  if (!by && show.type === "sum") {
    return t`Total ${name}`;
  }
  if (!by && show.type === "avg") {
    return t`Average ${name}`;
  }
  if (!by) {
    return name;
  }
  const field = by.columnName;
  if (by.every === "month") {
    return t`${name} by month`;
  }
  if (show.type === "rows") {
    return t`How many rows, by ${field}`;
  }
  if (order === "largest") {
    return t`${name} by ${field}, largest first`;
  }
  return t`${name} by ${field}`;
}
