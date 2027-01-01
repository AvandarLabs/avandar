/** Where a big number sits once the columns of its row are stacked. */
export type NumberPlace = {
  /** First or second of a pair, or the last of an odd run, on its own. */
  side: "start" | "end" | "alone";

  /** Whether it is on the very first line of the stacked row. */
  isOnFirstLine: boolean;
};

/**
 * Pairs the big numbers of one row for a narrow page. `blocks` are the row's
 * blocks in the order a phone shows them: column by column, top to bottom.
 * Anything between two numbers ends the pair.
 */
export function getNumberPlaces(
  blocks: ReadonlyArray<Readonly<{ id: string; isNumber: boolean }>>,
): ReadonlyMap<string, NumberPlace> {
  const places = new Map<string, NumberPlace>();
  let runStart = 0;
  blocks.forEach(({ id, isNumber }, index) => {
    if (!isNumber) {
      runStart = index + 1;
      return;
    }
    const position = index - runStart;
    const isFirstOfPair = position % 2 === 0;
    const hasPartner = blocks[index + 1]?.isNumber === true;
    places.set(id, {
      side: !isFirstOfPair ? "end" : hasPartner ? "start" : "alone",
      isOnFirstLine: runStart === 0 && position < 2,
    });
  });
  return places;
}
