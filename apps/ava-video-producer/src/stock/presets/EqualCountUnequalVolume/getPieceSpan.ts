/** The frames on which sizes come to the counted items. */
export const VOLUME_CUES = {
  /** The size of every item starts to grow from the zero. */
  sizes: 46,
  /** All items have their full length. */
  measured: 87,
  /** The first piece of each total starts to be laid. */
  pieces: 88,
  /** What the totals are can be read, whatever the theme's motion is. */
  named: 98,
  /** The last piece of each total lies. */
  laid: 120,
  /** Both totals are told. */
  totals: 121,
};

/** The frames in which one item is added to the total of its shelf. */
export function getPieceSpan({
  index,
  numItems,
}: Readonly<{ index: number; numItems: number }>): {
  from: number;
  to: number;
} {
  const { pieces, laid } = VOLUME_CUES;
  const getEnd = (numLaid: number) => {
    return pieces + Math.floor(((laid - pieces) * numLaid) / numItems);
  };
  return { from: getEnd(index), to: getEnd(index + 1) };
}
