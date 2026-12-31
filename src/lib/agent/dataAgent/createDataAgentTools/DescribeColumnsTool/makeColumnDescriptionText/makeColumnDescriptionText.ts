import { propEq } from "@avandar/utils";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import type {
  ColumnDetail,
  ColumnDetails,
  ColumnFormat,
} from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/** What one `describe_columns` result says, before it is written as text. */
export type ColumnDescription = {
  /** The dataset's alias, such as `t0`. */
  alias: string;
  /** The columns' details. Their own `labels` are never written. */
  details: ColumnDetails;
  /** Whether the model asked for labels. */
  asksForLabels: boolean;
  /** The lists the model may read. */
  sharedLists: readonly ColumnLabelList[];
  /** Columns whose list fits only when asked for on its own. */
  droppedColumnNames: readonly string[];
};

/** The day Excel counts from, as DuckDB date arithmetic needs it. */
const EXCEL_EPOCH_SQL = "DATE '1899-12-30'";

function _formatEmptyShare({
  column,
  rowCount,
}: {
  column: ColumnDetail;
  rowCount: number;
}): string {
  const emptyCount = rowCount - column.filledCount;
  const percent = (emptyCount / rowCount) * 100;
  return emptyCount > 0 && percent < 1
    ? "under 1% empty"
    : percent > 99
      ? "over 99% empty"
      : `${Math.round(percent)}% empty`;
}

function _formatDistinctCount(column: ColumnDetail): string {
  const distinctCountText = `${column.isDistinctExact ? "" : "about "}${column.distinctCount}`;
  return column.distinctCount === 1
    ? `${distinctCountText} different value`
    : `${distinctCountText} different values`;
}

/** How to read the stored values, with SQL the model can copy. */
function _formatStoredForm({
  columnName,
  format,
}: {
  columnName: string;
  format: ColumnFormat;
}): string {
  const name = quoteSqlIdentifier(columnName);
  switch (format.kind) {
    case "excel_serial_date":
      return `Dates stored as Excel serial numbers. Read them with ${EXCEL_EPOCH_SQL} + CAST(floor(TRY_CAST(${name} AS DOUBLE)) AS INTEGER).`;
    case "text_number":
      return `Numbers stored as text. Read them with TRY_CAST(${name} AS DOUBLE).`;
    case "text_date": {
      const conversion = `Dates stored as text. Read them with try_strptime(${name}, ${quoteSqlLiteral(format.format)}).`;
      return format.isDayMonthAmbiguous
        ? `${conversion} Every date also reads with the day first, so the order is unclear. Say in summary which order you used.`
        : conversion;
    }
  }
}

function _formatLabels({
  columnName,
  description,
}: {
  columnName: string;
  description: ColumnDescription;
}): string {
  const shared = description.sharedLists.find(propEq("columnName", columnName));
  if (shared) {
    const labels = shared.labels.map((label) => {
      return JSON.stringify(label);
    });
    return `Labels: ${labels.join(", ")}.`;
  }
  return description.droppedColumnNames.includes(columnName)
    ? "Labels left out because the lists are too long together. Ask for this column on its own."
    : "Labels not available.";
}

function _formatColumn({
  column,
  description,
}: {
  column: ColumnDetail;
  description: ColumnDescription;
}): string {
  if (column.filledCount === 0) {
    return `- ${column.name}: completely empty.`;
  }
  const { rowCount } = description.details;
  return [
    `- ${column.name}: ${_formatEmptyShare({ column, rowCount })}, ${_formatDistinctCount(column)}.`,
    ...(column.format
      ? [_formatStoredForm({ columnName: column.name, format: column.format })]
      : []),
    ...(description.asksForLabels
      ? [_formatLabels({ columnName: column.name, description })]
      : []),
  ].join(" ");
}

/**
 * The text the model reads for one `describe_columns` call: the row count,
 * then one line per column. A list the user refused, a list the safety check
 * withheld, and a column that has no list all read the same, so the text
 * never says which one it was.
 *
 * Called by the tool, and again by `hideWithdrawnLabels` when the user has
 * stopped sharing a list the text holds.
 */
export function makeColumnDescriptionText(
  description: ColumnDescription,
): string {
  const { alias, details } = description;
  if (details.rowCount === 0) {
    return `${alias} has no rows.`;
  }
  const rowWord = details.rowCount === 1 ? "row" : "rows";
  return [
    `${alias} has ${details.rowCount} ${rowWord}.`,
    ...details.columns.map((column) => {
      return _formatColumn({ column, description });
    }),
  ].join("\n");
}
