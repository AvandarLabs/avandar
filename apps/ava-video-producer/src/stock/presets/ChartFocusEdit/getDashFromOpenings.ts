/** A stretch of an upright line that is left open. */
export type RuleOpening = { top: number; bottom: number };

/** Longer than any line on the canvas, so that no pattern starts again. */
const REST = 2000;

/**
 * The dash pattern that leaves an upright line open where labels stand on it.
 * Read by `ChartRule`. The line itself stays the same path, so a hand-drawn
 * one does not change its shape when a label passes. Undefined for a line
 * without openings.
 *
 * A label may reach past an end of the line. Its opening stops there, because
 * a browser ignores a pattern with a length below zero.
 */
export function getDashFromOpenings({
  top,
  bottom,
  openings,
}: Readonly<{
  /** Where the line starts and ends. */
  top: number;
  bottom: number;
  openings: readonly RuleOpening[];
}>): string | undefined {
  const clipped = openings
    .map((opening) => {
      return {
        top: Math.max(top, opening.top),
        bottom: Math.min(bottom, opening.bottom),
      };
    })
    .filter((opening) => {
      return opening.bottom > opening.top;
    });
  if (clipped.length === 0) {
    return undefined;
  }
  const merged = clipped
    .sort((first, second) => {
      return first.top - second.top;
    })
    .reduce<RuleOpening[]>((spans, opening) => {
      const last = spans[spans.length - 1];
      return last && opening.top <= last.bottom
        ? [
            ...spans.slice(0, -1),
            { top: last.top, bottom: Math.max(last.bottom, opening.bottom) },
          ]
        : [...spans, opening];
    }, []);
  const lengths = merged.flatMap((opening, index) => {
    const start = merged[index - 1]?.bottom ?? top;
    return [opening.top - start, opening.bottom - opening.top];
  });
  return [...lengths, REST, 0].join(" ");
}
