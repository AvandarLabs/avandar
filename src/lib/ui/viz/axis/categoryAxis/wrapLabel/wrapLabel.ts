/**
 * Breaks an axis label between words into at most `maxLines` lines, each no
 * wider than `maxWidth`. Undefined when it cannot fit, for example because
 * one word is too wide, so the caller can try another layout.
 */
export function wrapLabel({
  text,
  maxWidth,
  maxLines,
  measureText,
}: Readonly<{
  text: string;
  maxWidth: number;
  maxLines: number;
  measureText: (text: string) => number;
}>): string[] | undefined {
  if (maxWidth <= 0 || maxLines < 1) {
    return undefined;
  }
  const trimmed = text.trim();
  if (trimmed === "") {
    return [""];
  }
  const lines: string[] = [];
  const doesFit = trimmed.split(/\s+/).every((word) => {
    const lastLine = lines.at(-1);
    if (lastLine !== undefined) {
      const extendedLine = `${lastLine} ${word}`;
      if (measureText(extendedLine) <= maxWidth) {
        lines[lines.length - 1] = extendedLine;
        return true;
      }
    }
    if (lines.length >= maxLines || measureText(word) > maxWidth) {
      return false;
    }
    lines.push(word);
    return true;
  });
  return doesFit ? lines : undefined;
}
