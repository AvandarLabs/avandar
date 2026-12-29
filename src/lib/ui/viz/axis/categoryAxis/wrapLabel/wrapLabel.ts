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
  const lines = text
    .trim()
    .split(/\s+/)
    .reduce<string[]>((previousLines, word) => {
      const lastLine = previousLines.at(-1);
      const extendedLine = `${lastLine} ${word}`;
      return lastLine !== undefined && measureText(extendedLine) <= maxWidth
        ? [...previousLines.slice(0, -1), extendedLine]
        : [...previousLines, word];
    }, []);
  const doesFit =
    lines.length <= maxLines &&
    lines.every((line) => {
      return measureText(line) <= maxWidth;
    });
  return doesFit ? lines : undefined;
}
