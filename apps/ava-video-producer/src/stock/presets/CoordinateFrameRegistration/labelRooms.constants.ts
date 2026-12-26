type Room = Readonly<{
  y: number;
  bottom: number;
  width: number;
  maxLines: number;
}>;

/** The room of every label, from its usual first baseline down. */
export const LABEL_ROOMS = {
  context: { y: 34, bottom: 62, width: 880, maxLines: 2 },
  before: { y: 78, bottom: 114, width: 420, maxLines: 3 },
  after: { y: 78, bottom: 114, width: 400, maxLines: 3 },
  frame: { y: 132, bottom: 139, width: 330, maxLines: 2 },
  unit: { y: 150, bottom: 156, width: 330, maxLines: 2 },
  /** The number of a line, or of the edge of a grid in its own numbers. */
  number: { y: 448, bottom: 451, width: 44, maxLines: 1 },
  /** What the second grid calls an edge of the first, sign and decimals too. */
  edge: { y: 448, bottom: 451, width: 72, maxLines: 1 },
  /** Which grid the numbers over the first one belong to. */
  overlayName: { y: 450, bottom: 455, width: 570, maxLines: 1 },
  name: { y: 469, bottom: 488, width: 212, maxLines: 3 },
  id: { y: 485, bottom: 503, width: 212, maxLines: 1 },
  sourcePair: { y: 520, bottom: 552, width: 180, maxLines: 3 },
  targetPair: { y: 562, bottom: 597, width: 180, maxLines: 3 },
} as const satisfies Record<string, Room>;

/** From the last baseline of a name to its ID, in parts of the type size. */
export const ID_LINE = 1.3;
