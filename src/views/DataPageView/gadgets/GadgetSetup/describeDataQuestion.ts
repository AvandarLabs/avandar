import { t } from "@lingui/core/macro";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";

/** Labels suggested answers with the dataset's own column names. */
export function describeDataQuestion(question: DataQuestion.T): string {
  const { show, by, order } = question;
  if (show.type === "every_row") {
    return t`Every row, as a table`;
  }
  let name = show.type === "rows" ? t`How many rows` : show.columnName;
  if (show.type === "avg") {
    name = t`Average ${name}`;
  } else if (show.type === "max") {
    name = t`Highest ${name}`;
  } else if (show.type === "min") {
    name = t`Lowest ${name}`;
  }
  if (!by && show.type === "sum") {
    return t`Total ${name}`;
  }
  if (!by) {
    return name;
  }
  const field = by.columnName;
  if (by.every === "day") {
    return t`${name} by day`;
  }
  if (by.every === "week") {
    return t`${name} by week`;
  }
  if (by.every === "month") {
    return t`${name} by month`;
  }
  if (by.every === "quarter") {
    return t`${name} by quarter`;
  }
  if (by.every === "year") {
    return t`${name} by year`;
  }
  if (show.type === "rows") {
    return t`How many rows, by ${field}`;
  }
  if (order === "largest") {
    return t`${name} by ${field}, largest first`;
  }
  return t`${name} by ${field}`;
}
