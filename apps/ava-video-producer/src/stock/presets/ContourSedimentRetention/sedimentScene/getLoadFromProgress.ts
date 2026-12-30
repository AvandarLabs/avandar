import { LANE_RISE } from "./getSedimentLaneFromPaint";
import { getSmoothStep } from "./getSmoothStep";
import { getSoftStop } from "./getSoftStop";
import { EXPORT_REST, LOAD, TREATMENT } from "./sedimentScene.constants";

/** One stretch of sediment: where it lies and how thick it is. */
export type SedimentBand = { left: number; right: number; thickness: number };

/** The load at one moment of its run, in one piece or in two. */
export type LoadPose = {
  /** The whole load, until the treatment parts it. */
  whole: SedimentBand | undefined;
  /** The part that stays behind the treatment. Undefined when it is zero. */
  retained: SedimentBand | undefined;
  /** The part that passes over the treatment. Undefined when it is zero. */
  exported: SedimentBand | undefined;
  /** The place on the lane where the load parts. */
  border: number;
};

/** Where the border is halfway through its run: just past the treatment. */
const BORDER_HALFWAY = 546;
/** Border positions over which the deposit slows down into its place. */
const SETTLE_EASE = 30;
/** Where the border is once the deposit rests against the treatment. */
export const SETTLED_BORDER = TREATMENT.seated.x + SETTLE_EASE;

/**
 * The border between the two parts, on one smooth path from the load's own
 * place, past the treatment, to where the export rests. It only ever moves
 * downhill, and slows down on the flat ground.
 */
function _getBorder({
  progress,
  start,
}: Readonly<{ progress: number; start: number }>): number {
  const end = EXPORT_REST.left;
  const bend = 2 * BORDER_HALFWAY - (start + end) / 2;
  const rest = 1 - progress;
  return (
    rest * rest * start + 2 * rest * progress * bend + progress * progress * end
  );
}

/** The exported part draws together as it slows, and keeps its area. */
function _getExportedBand({
  border,
  share,
}: Readonly<{ border: number; share: number }>): SedimentBand {
  const gathered = getSmoothStep({
    value: border,
    from: BORDER_HALFWAY,
    to: EXPORT_REST.left,
  });
  const width = LOAD.width + (EXPORT_REST.width - LOAD.width) * gathered;
  return {
    left: border,
    right: border + width * share,
    thickness: (LOAD.thickness * LOAD.width) / width,
  };
}

/**
 * Where the load is at one point of its run. The exported part is the
 * downhill end of the load and the retained part the uphill end, so neither
 * has to pass the other. Both take their width from the same mass, and a part
 * of zero mass is left out. Used by `getSedimentSceneFromFrame`.
 */
export function getLoadFromProgress({
  progress,
  retainedShare,
  exportedShare,
}: Readonly<{
  progress: number;
  retainedShare: number;
  exportedShare: number;
}>): LoadPose {
  const retainedWidth = LOAD.width * retainedShare;
  const border = _getBorder({ progress, start: LOAD.left + retainedWidth });
  const exported = _getExportedBand({ border, share: exportedShare });
  if (border <= LANE_RISE.from) {
    const left = border - retainedWidth;
    const whole = { left, right: exported.right, thickness: LOAD.thickness };
    return { whole, retained: undefined, exported: undefined, border };
  }
  const face = getSoftStop({
    value: border,
    limit: TREATMENT.seated.x,
    ease: SETTLE_EASE,
  });
  return {
    whole: undefined,
    retained:
      retainedShare > 0
        ? { left: face - retainedWidth, right: face, thickness: LOAD.thickness }
        : undefined,
    exported: exportedShare > 0 ? exported : undefined,
    border,
  };
}
