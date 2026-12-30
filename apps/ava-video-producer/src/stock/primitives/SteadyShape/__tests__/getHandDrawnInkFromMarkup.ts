/** One hand-drawn line of a frame: its points and the room its ink takes. */
export type HandDrawnInk = {
  /** Ends and control points, between which every curve of the line stays. */
  points: Array<{ x: number; y: number }>;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/**
 * Every stroked line a hand-drawn theme paints in a frame, half its stroke
 * included. Use it on a drawing under a rough theme, where the paint helpers
 * for plain boxes see no outlines, for example to check that none of them
 * leaves the canvas. Plain shapes and fills are left out.
 */
export function getHandDrawnInkFromMarkup(markup: string): HandDrawnInk[] {
  return [
    // RoughJS writes whole paths of absolute moves, lines and cubic curves.
    ...markup.matchAll(/<path d="(M[^"a-zHVZ]*)" stroke="(#[^"]*)"([^>]*)>/g),
  ].map(([, d, , attributes]) => {
    const numbers = d.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
    const points = numbers.flatMap((x, index) => {
      return index % 2 === 0 ? [{ x, y: numbers[index + 1] }] : [];
    });
    const xs = points.map(({ x }) => {
      return x;
    });
    const ys = points.map(({ y }) => {
      return y;
    });
    const reach = Number(attributes.match(/stroke-width="([^"]*)"/)![1]) / 2;
    return {
      points,
      left: Math.min(...xs) - reach,
      top: Math.min(...ys) - reach,
      right: Math.max(...xs) + reach,
      bottom: Math.max(...ys) + reach,
    };
  });
}
