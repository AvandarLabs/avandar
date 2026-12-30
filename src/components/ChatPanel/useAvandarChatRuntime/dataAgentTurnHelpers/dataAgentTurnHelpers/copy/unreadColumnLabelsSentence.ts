import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/**
 * Names a shared column's labels in the chat reply when its query's filter
 * could not be read. "Uses" includes labels that the filter excludes.
 */
export function unreadColumnLabelsSentence(
  options: Readonly<ColumnLabelList>,
): string {
  const { columnName, labels } = options;
  const labelNames = labels.join(", ");
  return i18n._(
    msg`This answer uses these values of ${columnName}: ${labelNames}.`,
  );
}
