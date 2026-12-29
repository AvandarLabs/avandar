/** The way of the water: along the pipe, and down from its outlet. */
const START = { x: 220, y: 260 };
const TURN = 735;
const END = 430;
const ALONG = TURN - START.x;
const LENGTH = ALONG + END - START.y;

/** A stretch of the water's way, and how far along it starts. */
export type WaterPath = { d: string; start: number };

/**
 * The path of the water between two shares of its way, or undefined when
 * there is none.
 */
export function getWaterPath({
  from,
  to,
}: Readonly<{ from: number; to: number }>): WaterPath | undefined {
  const [start, end] = [from * LENGTH, to * LENGTH];
  if (end - start < 0.5) {
    return undefined;
  }
  const { x, y } = START;
  const first =
    start < ALONG ? `M${x + start} ${y}` : `M${TURN} ${y + start - ALONG}`;
  const along = start < ALONG ? ` H${x + Math.min(end, ALONG)}` : "";
  const down = end > ALONG ? ` V${y + end - ALONG}` : "";
  return { d: `${first}${along}${down}`, start };
}
