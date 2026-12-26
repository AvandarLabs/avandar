import {
  HISTORY_HEADING,
  INK,
  type RoundedFrame,
} from "../revisionLayoutHelpers";

/** A point in canvas units. */
export type Point = { x: number; y: number };

/**
 * One half of the outline's way: around half the card, up to the document,
 * and around half of that. The outline is a stretch of it that slides along.
 */
export type OutlineStrand = {
  points: Point[];
  length: number;
  /** Length of the stretch on the card, where the outline starts. */
  cardLength: number;
  /** Length of the stretch on the document, where it ends. */
  documentLength: number;
};

const NUM_CORNER_PIECES = 6;
/** Space kept beside the heading, on top of the line's own reach. */
const HEADING_GAP = 4;

function _getLength(points: readonly Point[]): number {
  return points.slice(1).reduce((length, { x, y }, index) => {
    return length + Math.hypot(x - points[index].x, y - points[index].y);
  }, 0);
}

/**
 * The stretch of a line between two distances from its start, for example
 * the part of a way that an outline covers at one frame.
 */
export function getStretchFromPoints({
  points,
  from,
  to,
}: Readonly<{ points: readonly Point[]; from: number; to: number }>): Point[] {
  return points.slice(1).reduce<{ at: number; stretch: Point[] }>(
    ({ at, stretch }, end, index) => {
      const start = points[index];
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      const first = Math.max(from, at);
      const last = Math.min(to, at + length);
      if (length === 0 || first >= last) {
        return { at: at + length, stretch };
      }
      const getPoint = (distance: number) => {
        const share = (distance - at) / length;
        return {
          x: start.x + (end.x - start.x) * share,
          y: start.y + (end.y - start.y) * share,
        };
      };
      return {
        at: at + length,
        stretch: [
          ...(stretch.length === 0 ? [getPoint(first)] : stretch),
          getPoint(last),
        ],
      };
    },
    { at: 0, stretch: [] },
  ).stretch;
}

/** The whole frame as one line, from a point on one side and back to it. */
function _getLoop({
  frame,
  side,
  x,
}: Readonly<{
  frame: RoundedFrame;
  side: "top" | "bottom";
  x: number;
}>): Point[] {
  const { left, top, width, height, radius } = frame;
  const near = side === "top" ? top : top + height;
  const inward = side === "top" ? 1 : -1;
  const numPieces = radius > 0 ? NUM_CORNER_PIECES : 0;
  const nearCenter = near + inward * radius;
  const farCenter = near + inward * (height - radius);
  const corners = [
    { x: left + width - radius, y: nearCenter },
    { x: left + width - radius, y: farCenter },
    { x: left + radius, y: farCenter },
    { x: left + radius, y: nearCenter },
  ].flatMap((center, corner) => {
    return Array.from({ length: numPieces + 1 }, (_, piece) => {
      const turn = corner - 1 + (numPieces ? piece / numPieces : 0);
      return {
        x: center.x + radius * Math.cos((turn * Math.PI) / 2),
        y: center.y + inward * radius * Math.sin((turn * Math.PI) / 2),
      };
    });
  });
  return [{ x, y: near }, ...corners, { x, y: near }];
}

/** Both halves of a frame, each from the given point to the far side. */
function _getHalves(loop: Point[]): [Point[], Point[]] {
  const half = _getLength(loop) / 2;
  const getHalf = (points: Point[]) => {
    return getStretchFromPoints({ points, from: 0, to: half });
  };
  return [getHalf(loop), getHalf([...loop].reverse())];
}

function _clamp({
  value,
  low,
  high,
}: Readonly<{ value: number; low: number; high: number }>): number {
  return Math.min(high, Math.max(low, value));
}

/** The straight part of a frame's top or bottom edge. */
function _getEdge(frame: RoundedFrame): { low: number; high: number } {
  return {
    low: frame.left + frame.radius,
    high: frame.left + frame.width - frame.radius,
  };
}

/** The level stretch between heading and cards, where one is needed. */
function _getLane({
  exitX,
  entryX,
  cardTop,
  reach,
}: Readonly<{
  exitX: number;
  entryX: number;
  cardTop: number;
  reach: number;
}>): Point[] {
  if (exitX === entryX) {
    return [];
  }
  const { y: baseline, fontSizes } = HISTORY_HEADING;
  const headingBottom = baseline + fontSizes[0] * INK.below;
  const y = Math.max((headingBottom + cardTop) / 2, headingBottom + reach);
  return [
    { x: exitX, y },
    { x: entryX, y },
  ];
}

/**
 * Lays out the way an outline takes from a saved card to the document, for
 * `RestoreImpression` to draw a moving stretch of. It leaves the card's top
 * edge, passes right of the history heading, and splits around both frames,
 * so no part of it ever lies on text.
 */
export function getOutlineStrandsFromAnchors({
  card,
  document,
  headingRight,
  reach,
}: Readonly<{
  card: RoundedFrame;
  document: RoundedFrame;
  /** Right end of the history heading's ink, which the way must clear. */
  headingRight: number;
  /** How far the outline's ink reaches from the line it follows. */
  reach: number;
}>): OutlineStrand[] {
  const entry = _getEdge(document);
  const entryX = _clamp({
    value: card.left + card.width / 2,
    low: Math.max(entry.low, headingRight + reach + HEADING_GAP),
    high: entry.high,
  });
  const exitX = _clamp({ value: entryX, ..._getEdge(card) });
  const lane = _getLane({ exitX, entryX, cardTop: card.top, reach });
  const cardHalves = _getHalves(
    _getLoop({ frame: card, side: "top", x: exitX }),
  );
  const documentHalves = _getHalves(
    _getLoop({ frame: document, side: "bottom", x: entryX }),
  );
  return cardHalves.map((cardHalf, index) => {
    const points = [
      ...[...cardHalf].reverse(),
      ...lane,
      ...documentHalves[index],
    ];
    return {
      points,
      length: _getLength(points),
      cardLength: _getLength(cardHalf),
      documentLength: _getLength(documentHalves[index]),
    };
  });
}
