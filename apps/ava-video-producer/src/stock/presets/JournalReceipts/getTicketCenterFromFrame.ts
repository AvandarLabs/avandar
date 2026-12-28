import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { TICKET } from "./getNotchedPath";
import { getPocketFromFoldDirection } from "./getPocketFromFoldDirection";
import { TRAVEL_FRAMES } from "./journalTimingHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { JournalGeometry } from "./getJournalGeometryFromFrame";
import type { Input } from "./JournalReceipts.schema";

type Point = { x: number; y: number };
/** Out of the pocket, along the lane, and into the note. */
type Legs = [Point[], Point[], Point[]];

/** How much of a ticket shows in the mouth on its first frame. */
const FIRST_PEEK = 6;

/** Where the lane runs: under notes in columns, or beside notes in rows. */
const LANES: Record<Input["foldDirection"], number> = {
  horizontal: 496,
  vertical: 632,
};
/** The middle of the gutter between notes in columns and the pocket. */
const GUTTER_X = 783;

/**
 * The frame each leg starts and the last one ends on, counted from the
 * departure. A ticket has left the lane before the next one enters it.
 */
const LEG_FRAMES = [0, 10, 15, TRAVEL_FRAMES];

/**
 * How much of a leg goes at an even pace. The rest follows the theme's curve,
 * which alone may be as good as there well before the leg's last frame.
 */
const EVEN_SHARE = 0.3;

function _getLegs({
  direction,
  note,
}: Readonly<{
  direction: Input["foldDirection"];
  note: JournalGeometry;
}>): Legs {
  const { mouth } = getPocketFromFoldDirection(direction);
  const start = {
    x: mouth.x + mouth.width + TICKET.width / 2 - FIRST_PEEK,
    y: mouth.y + mouth.height / 2,
  };
  const at = LANES[direction];
  if (direction === "horizontal") {
    const x = note.receiptX + note.receiptWidth / 2;
    const dockY = note.receiptY + note.receiptHeight - TICKET.height / 2;
    const corner = { x: GUTTER_X, y: at };
    return [
      [start, { x: GUTTER_X, y: start.y }, corner],
      [corner, { x, y: at }],
      [
        { x, y: at },
        { x, y: dockY },
      ],
    ];
  }
  const y = note.receiptY + note.receiptHeight / 2;
  const dockX = note.receiptX + note.receiptWidth - TICKET.width / 2;
  return [
    [start, { x: at, y: start.y }],
    [
      { x: at, y: start.y },
      { x: at, y },
    ],
    [
      { x: at, y },
      { x: dockX, y },
    ],
  ];
}

function _getPointAlong({
  points,
  progress,
}: Readonly<{ points: readonly Point[]; progress: number }>): Point {
  const lengths = points.slice(1).map((point, index) => {
    return Math.hypot(point.x - points[index].x, point.y - points[index].y);
  });
  const total = lengths.reduce((sum, length) => {
    return sum + length;
  }, 0);
  const { point } = lengths.reduce(
    ({ point: reached, left }, length, index) => {
      const share = length === 0 ? 1 : Math.min(1, left / length);
      const [from, to] = [points[index], points[index + 1]];
      return left <= 0
        ? { point: reached, left }
        : {
            point: {
              x: from.x + (to.x - from.x) * share,
              y: from.y + (to.y - from.y) * share,
            },
            left: left - length,
          };
    },
    { point: points[0], left: total * progress },
  );
  return point;
}

type GetTicketCenterFromFrameOptions = {
  frame: number;
  departAt: number;
  direction: Input["foldDirection"];
  note: JournalGeometry;
  motion: VideoMotion;
};

/**
 * The middle of a compact ticket on its way from the pocket to its own note.
 * The theme's curve shapes each leg. The ticket moves on every frame of its
 * travel, is still on its way on the last but one, and lands exactly on the
 * last, clear of every other note and of
 * the tickets before and after it.
 */
export function getTicketCenterFromFrame({
  frame,
  departAt,
  direction,
  note,
  motion,
}: Readonly<GetTicketCenterFromFrameOptions>): Point {
  const elapsed = frame - departAt;
  const leg = elapsed <= LEG_FRAMES[1] ? 0 : elapsed <= LEG_FRAMES[2] ? 1 : 2;
  const [from, to] = [LEG_FRAMES[leg], LEG_FRAMES[leg + 1]];
  const { easing } = motion.travel;
  const even = Math.min(1, Math.max(0, (elapsed - from) / (to - from)));
  const themed = getSteadyProgress({ frame: elapsed, from, to, easing });
  return _getPointAlong({
    points: _getLegs({ direction, note })[leg],
    progress: EVEN_SHARE * even + (1 - EVEN_SHARE) * themed,
  });
}
