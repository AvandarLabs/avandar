import { CALLOUT, PLOT, ROW } from "../../BarRace.constants";
import { getBarPoseFromProgress } from "../../getBarPoseFromProgress/getBarPoseFromProgress";
import { getBarGrounds } from "../getBarGrounds";
import { getLeaderKnee } from "../getLeaderKnee";
import { getLeadersFromPaths } from "../getLeadersFromPaths";
import { getOriginGlyphXs } from "../getOriginGlyphXs";
import type { RaceBar, RaceProgress } from "../../BarRace.types";
import type { LeaderPath } from "../getLeadersFromPaths";
import type {
  BarBox,
  LeaderLane,
  RacePoint,
  RaceSegment,
} from "../raceGeometry.types";

/** Everything one bar paints at one moment, apart from its colors. */
export type BarDrawing = {
  value: number;
  box: BarBox;
  /** The parts of its row that only this bar may paint. */
  ground: readonly BarBox[];
  /** The drawn pieces of the line from the bar's end to its callout. */
  leader: readonly RaceSegment[];
  originGlyph: RacePoint;
  /** The middle of the callout's row, which never moves. */
  slotY: number;
};

/** Widths of the painted lines, as the theme draws them. */
export type RaceLineWidths = { leader: number; tick: number };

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

function _getSlotY(bar: RaceBar): number {
  return ROW.top + bar.to * ROW.pitch + ROW.height / 2;
}

/** The way of one leader: level in its lane, then straight to its callout. */
function _getLeaderPath({
  end,
  lane,
  grown,
  slotY,
}: Readonly<{
  end: number;
  lane: LeaderLane;
  /** Every bar at its full length, so no leader moves while they grow. */
  grown: readonly BarBox[];
  slotY: number;
}>): LeaderPath {
  const knee = getLeaderKnee({
    ownEnd: grown[lane.index].right,
    lane,
    slotY,
    others: grown.filter((_, index) => {
      return index !== lane.index;
    }),
  });
  return [
    { x: end, y: lane.y },
    ...(knee > end ? [{ x: knee, y: lane.y }] : []),
    { x: CALLOUT.left, y: slotY },
  ];
}

/**
 * Poses the whole race at one moment and shares the ground out, so that no
 * bar, line or mark is ever painted over another one. Where rows meet, each
 * bar keeps stripes of its own. Every line leaves its bar in a lane of its
 * own and turns to its callout once it is past the bars in its way. Read by
 * `BarRace` for every frame.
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
  const getBoxes = ({ t, enter }: Readonly<RaceProgress>): BarBox[] => {
    return bars.map((bar) => {
      const pose = getBarPoseFromProgress({ t, enter, bar });
      return _getBox({ ...pose, tick: widths.tick });
    });
  };
  const boxes = getBoxes(progress);
  const grown = getBoxes({ ...progress, enter: 1 });
  const grounds = getBarGrounds({ boxes, leaderWidth: widths.leader });
  const leaders = getLeadersFromPaths({
    paths: grounds.lanes.map((lane, index) => {
      const slotY = _getSlotY(bars[index]);
      return _getLeaderPath({ end: boxes[index].right, lane, grown, slotY });
    }),
    width: widths.leader,
  });
  const glyphXs = getOriginGlyphXs({ bars, boxes });
  return bars.map((bar, index) => {
    const { value, y } = getBarPoseFromProgress({ ...progress, bar });
    return {
      value,
      box: boxes[index],
      ground: grounds.patches[index],
      leader: leaders[index],
      originGlyph: { x: glyphXs[index], y: y + ROW.height / 2 },
      slotY: _getSlotY(bar),
    };
  });
}
