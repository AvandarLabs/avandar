/** The line height every text of the count has room for at its fullest. */
const ROOMY_LINE_HEIGHT = 1.3;

/**
 * The theme's line height, unchanged while the lines fit their room. A theme
 * may set any line height, so lines that would run into what stands under them
 * move together, only as far as they need to and never closer than 1.3.
 */
export function getLineHeightInRoom({
  lineHeight = ROOMY_LINE_HEIGHT,
  gaps,
  room,
}: Readonly<{
  /** What the theme sets, as a share of the type size. */
  lineHeight: number | undefined;
  /** The type sizes of all lines that have a line above them, added up. */
  gaps: number;
  /** Canvas between the first and the last baseline of the block. */
  room: number;
}>): number {
  return gaps === 0
    ? lineHeight
    : Math.min(lineHeight, Math.max(ROOMY_LINE_HEIGHT, room / gaps));
}
