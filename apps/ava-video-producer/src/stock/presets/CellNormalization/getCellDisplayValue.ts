/** The paint substitutions and their key, in reading order. */
export const CELL_WHITESPACE = [
  { source: " ", mark: "·", name: "space" },
  { source: "\t", mark: "⇥", name: "tab" },
  { source: "\n", mark: "↵", name: "new line" },
  { source: "\r", mark: "␍", name: "carriage return" },
] as const;

/** Provides CellLiteralValue with the optional visible whitespace marks. */
export function getCellDisplayValue(
  value: string,
  showWhitespace: boolean,
): string {
  return showWhitespace
    ? CELL_WHITESPACE.reduce((text, { source, mark }) => {
        return text.replaceAll(source, mark);
      }, value)
    : value;
}
