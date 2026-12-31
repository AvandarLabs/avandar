import type { CountedColumn } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/ColumnLabelCounts";

/** Chinese writes no spaces, so a label there has no word boundary. */
const HAN_PATTERN = /\p{Script=Han}/u;

function _normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mn}+/gu, "")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

function _escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whether the text names the label, ignoring case and accents. */
function _namesLabel({
  normalizedText,
  label,
}: {
  normalizedText: string;
  label: string;
}): boolean {
  const normalizedLabel = _normalize(label);
  return HAN_PATTERN.test(normalizedLabel)
    ? normalizedText.includes(normalizedLabel)
    : new RegExp(
        `(?<![\\p{L}\\p{N}])${_escapePattern(normalizedLabel)}(?![\\p{L}\\p{N}])`,
        "u",
      ).test(normalizedText);
}

function _describeColumn(column: CountedColumn): string {
  const groups = column.groups.map((labels) => {
    return labels
      .map((label) => {
        return label.trim();
      })
      .join(", ");
  });
  return `${column.columnName}: ${groups.join(" / ")}`;
}

/**
 * An answer's text with a line for every column whose counted labels it does
 * not all name, such as `Estado: En revisión, Recibida`. The line is only
 * the data's own words, so it needs no translation. Two groups counted side
 * by side are separated by a slash. Use it on a query's or a dashboard
 * block's summary, so the person always sees which labels were counted.
 */
export function nameCountedLabels(
  options: Readonly<{ text: string; columns: readonly CountedColumn[] }>,
): string {
  const normalizedText = _normalize(options.text);
  const lines = options.columns
    .filter((column) => {
      return !column.groups.flat().every((label) => {
        return _namesLabel({ normalizedText, label });
      });
    })
    .map(_describeColumn);
  return [options.text, ...lines].join("\n\n");
}
