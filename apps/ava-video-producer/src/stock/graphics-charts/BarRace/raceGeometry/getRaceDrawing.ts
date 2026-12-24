import { CALLOUT, LEADER_GAP, PLOT, ROW, SEAM } from "../BarRace.constants";
import { getBarPoseFromProgress } from "../getBarPoseFromProgress";
import { getLeaderKnee } from "./getLeaderKnee";
import { getOriginGlyphXs } from "./getOriginGlyphXs";
import { getStripesFromBoxes, getTipY } from "./getStripesFromBoxes";
import { getSegmentsOutsideShapes, getStripsFromPoints } from "./shapeMath";
import type { RaceBar, RaceProgress } from "../BarRace.types";
import type {
  BarBox,
  RacePoint,
  RaceSegment,
  RaceShape,
} from "./raceGeometry.types";

/** Everything one bar paints at one moment, apart from its colors. */
export type BarDrawing = Readonly<{
  value: number;
  box: BarBox;
  /** The part of its row that only this bar may paint. */
  stripe: RaceShape;
  /** The gaps in that part, where the lines of other bars pass. */
  gaps: readonly RaceShape[];
  /** The drawn pieces of the line from the bar's end to its callout. */
  leader: readonly RaceSegment[];
  originGlyph: RacePoint;
  /** The middle of the callout's row, which never moves. */
  slotY: number;
}>;

/** Widths of the painted lines, as the theme draws them. */
export type RaceLineWidths = Readonly<{ leader: number; tick: number }>;

/**
 * The share of the race in which each leader straightens. No two bars can
 * meet before a ninth of it, or pass each other before a quarter.
 */
const STRAIGHT_AT = 0.2;

function _getBox({
  value,
  y,
  tick,
}: Readonly<{ value: number; y: number; tick: number }>): BarBox {
  const length = value * PLOT.unitLength;
  // A bar without length still has a tick, centered on the origin.
  return {
    left: PLOT.left + Math.min(0, Math.max(length - tick, -tick / 2)),
    right: PLOT.left + Math.max(length, tick / 2),
    top: y,
    bottom: y + ROW.height,
  };
}

function _getOthers<Item>({
  all,
  index,
}: Readonly<{ all: readonly Item[]; index: number }>): Item[] {
  return all.filter((_, position) => {
    return position !== index;
  });
}

function _getSlotY(bar: RaceBar): number {
  return ROW.top + bar.to * ROW.pitch + ROW.height / 2;
}

function _getLeaderPoints({
  bars,
  boxes,
  index,
  t,
}: Readonly<{
  bars: readonly RaceBar[];
  boxes: readonly BarBox[];
  index: number;
  t: number;
}>): RacePoint[] {
  const { right } = boxes[index];
  const slotY = _getSlotY(bars[index]);
  const y = getTipY({ boxes, index });
  // Rows of Period 01, where the leader may still have to run around others.
  const settled = bars.map((bar) => {
    return _getBox({
      ...getBarPoseFromProgress({ bar, t: 0, enter: 1 }),
      tick: 0,
    });
  });
  const knee = getLeaderKnee({
    own: settled[index],
    others: _getOthers({ all: settled, index }),
    slotY,
  });
  const turned = Math.min(1, t / STRAIGHT_AT);
  const kneeX = Math.max(right, knee + (right - knee) * turned);
  return [
    { x: right, y },
    ...(kneeX > right ? [{ x: kneeX, y }] : []),
    { x: CALLOUT.left, y: slotY },
  ];
}

/**
 * The lines from the bars to their callouts. Where two of them cross, the
 * one of the later bar leaves a gap for the other.
 */
function _getLeaders({
  paths,
  width,
}: Readonly<{
  paths: ReadonlyArray<readonly RacePoint[]>;
  width: number;
}>): RaceSegment[][] {
  const rooms = paths.map((points) => {
    return getStripsFromPoints({ points, margin: LEADER_GAP + width });
  });
  return paths.map((points, index) => {
    return getSegmentsOutsideShapes({
      points,
      shapes: rooms.slice(0, index).flat(),
    });
  });
}

/**
 * Poses the whole race at one moment and shares the ground out, so that no
 * bar, line or mark is ever painted over another one. Where rows meet, each
 * bar keeps a stripe of its own. Where a line has to pass a bar or another
 * line, the other one leaves a gap. Read by `BarRace` for every frame.
 */
export function getRaceDrawing({
  bars,
  progress,
  widths,
}: Readonly<{
  bars: readonly RaceBar[];
  progress: RaceProgress;
  widths: RaceLineWidths;
}>): BarDrawing[] {
  const poses = bars.map((bar) => {
    return getBarPoseFromProgress({ ...progress, bar });
  });
  const boxes = poses.map((pose) => {
    return _getBox({ ...pose, tick: widths.tick });
  });
  const stripes = getStripesFromBoxes(boxes);
  const leaders = _getLeaders({
    paths: bars.map((_, index) => {
      return _getLeaderPoints({ bars, boxes, index, t: progress.t });
    }),
    width: widths.leader,
  });
  const rooms = leaders.map((pieces) => {
    return pieces.flatMap(({ from, to }) => {
      return getStripsFromPoints({
        points: [from, to],
        margin: widths.leader / 2 + SEAM,
      });
    });
  });
  const glyphXs = getOriginGlyphXs({ bars, boxes });
  return bars.map((bar, index) => {
    return {
      value: poses[index].value,
      box: boxes[index],
      stripe: stripes[index],
      gaps: _getOthers({ all: rooms, index }).flat(),
      leader: leaders[index],
      originGlyph: { x: glyphXs[index], y: poses[index].y + ROW.height / 2 },
      slotY: _getSlotY(bar),
    };
  });
}
