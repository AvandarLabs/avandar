import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ContributionWeave.schema";

const BAND_WIDTH = 48;
/** Space left at the edge of an upper band for the interrupted lower one. */
export const WEAVE_CUT_CLEARANCE = 4;
const SHUTTLE_X = 330;

type BandRect = { x: number; y: number; width: number; height: number };
type WeaveJoint = {
  weftOver: boolean;
  patch: BandRect;
  warpCut: number;
  weftCut: number;
};

/** Finite entrance stagger used by WeaveWarp and WeaveShuttle. */
export function getWeaveStagger(motion: VideoMotion): number {
  return Number.isFinite(motion.stagger.list) ? motion.stagger.list : 0;
}

/** The crossing, its two band centers, and the room cut from its lower band. */
export function getWeaveJoint(
  input: Input,
  row: number,
  column: number,
): WeaveJoint {
  const x = 400 + (column * 400) / (input.warp.length - 1);
  const y = 240 + (row * 180) / (input.weft.length - 1);
  const weftOver =
    (row + column) % 2 === Number(input.weaveStart === "under-first");
  return {
    weftOver,
    patch: {
      x: x - BAND_WIDTH / 2,
      y: y - BAND_WIDTH / 2,
      width: BAND_WIDTH,
      height: BAND_WIDTH,
    },
    warpCut: weftOver ? WEAVE_CUT_CLEARANCE : 0,
    weftCut: weftOver ? 0 : WEAVE_CUT_CLEARANCE,
  };
}

/** The advancing clip rectangle used by WeaveShuttle and the warp cutouts. */
export function getShuttleBand(
  input: Input,
  row: number,
  frame: number,
  motion: VideoMotion,
): BandRect {
  const from = 39 + row * 24;
  const progress = getSteadyProgress({
    frame,
    from,
    to: from + Math.max(8, Math.min(24, motion.scale(21))),
    easing: motion.travel.easing,
  });
  return {
    x: SHUTTLE_X,
    y: getWeaveJoint(input, row, 0).patch.y,
    width: 530 * progress,
    height: BAND_WIDTH,
  };
}

/** Adds a rectangular subpath to a band or a cut in that band. */
export function getBandPath({
  x,
  y,
  width,
  height,
}: Readonly<{ x: number; y: number; width: number; height: number }>): string {
  return `M${x} ${y}h${width}v${height}h${-width}Z`;
}
