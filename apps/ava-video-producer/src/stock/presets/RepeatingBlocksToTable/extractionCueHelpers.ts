/** The frames on which the table is read out of the sections. */
export const EXTRACTION_CUES = {
  /** The sections can be read in full. */
  read: 12,
  /** The heads of the table appear. */
  heads: 32,
  /** The first row appears, with a name and empty cells. */
  rows: 36,
  /** The whole empty table can be read, whatever the theme's motion is. */
  empty: 54,
  /** The first section has its turn. */
  filling: 56,
  /** The last section's turn is over after this many frames. */
  numFillingFrames: 44,
  /** The shared columns are checked, all at once. */
  columns: 100,
  /** They are checked, and the rows follow. */
  rowNames: 114,
  /** Nothing moves any more. */
  rest: 128,
};

/** The first and the last frame of something that has its turn. */
export type Turn = { from: number; last: number };

/** Splits a stretch of frames evenly, in whole frames, without a gap. */
function _getShare({
  from,
  numFrames,
  index,
  numShares,
}: Readonly<{
  from: number;
  numFrames: number;
  index: number;
  numShares: number;
}>): Turn {
  const getStart = (share: number) => {
    return from + Math.floor((share * numFrames) / numShares);
  };
  return { from: getStart(index), last: getStart(index + 1) - 1 };
}

/** The turn of a section, in which its own row fills and no other. */
export function getSectionTurn({
  index,
  numBlocks,
}: Readonly<{ index: number; numBlocks: number }>): Turn {
  const { filling, numFillingFrames } = EXTRACTION_CUES;
  return _getShare({
    from: filling,
    numFrames: numFillingFrames,
    index,
    numShares: numBlocks,
  });
}

/** The part of a section's turn in which both ends of one field light up. */
export function getFieldTurn({
  turn: { from, last },
  index,
  numFields,
}: Readonly<{ turn: Turn; index: number; numFields: number }>): Turn {
  return _getShare({
    from,
    numFrames: last - from + 1,
    index,
    numShares: numFields,
  });
}
