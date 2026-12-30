import { Motion } from "../../../motion";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ProvenancePeelback.schema";

type FrameOptions = { frame: number; motion: VideoMotion };

type Options = FrameOptions & {
  index: number;
  otherIndex: number;
  selected: boolean;
  arrangement: Input["sourceArrangement"];
};
/** Data for getSourceSheetGeometryFromSelectionAndFrame. */
type GetSourceSheetGeometryResult = {
  x: number;
  y: number;
  height: number;
  angle: number;
};

/** A sheet's top left corner, in canvas units. */
type Point = {
  /** From the left edge of the canvas. */
  x: number;
  /** From the top of the canvas. */
  y: number;
};
type ClaimPlaces = {
  /** As wide as every source sheet. */
  width: number;
  /** As high as the selected sheet. */
  height: number;
  /** In front of the stack. */
  stacked: Point;
  /** Once the sheets have come out. */
  settled: Point;
};

/** The claim's size and its place before and after the sheets come out. */
export const CLAIM: ClaimPlaces = {
  width: 400,
  height: 250,
  stacked: { x: 100, y: 160 },
  settled: { x: 64, y: 96 },
};
/** Where the selected sheet ends up, 32 units right of the claim. */
export const SELECTED_PLACE: Point = { x: 496, y: 96 };

/** How far the sheets have come. They never turn back or go too far. */
function _getPeeling({ frame, motion }: Readonly<FrameOptions>): number {
  return getForwardProgress({
    frame,
    ...getPeelbackScheduleFromMotion(motion).peeling,
    easing: getLandingEasingFromCurve(motion.travel.easing),
  });
}

/** The claim's corner, which `ProvenanceSummary` draws it from. */
export function getClaimOriginFromFrame(
  options: Readonly<FrameOptions>,
): Point {
  const t = _getPeeling(options);
  return {
    x: Motion.mix({ t, from: CLAIM.stacked.x, to: CLAIM.settled.x }),
    y: Motion.mix({ t, from: CLAIM.stacked.y, to: CLAIM.settled.y }),
  };
}

/**
 * One sheet's place: stacked behind the claim at first, then the selected
 * source beside it and the others under both. A fan tilts only the others.
 */
export function getSourceSheetGeometryFromSelectionAndFrame({
  index,
  otherIndex,
  selected,
  frame,
  arrangement,
  motion,
}: Readonly<Options>): GetSourceSheetGeometryResult {
  const peeling = _getPeeling({ frame, motion });
  const isTilted = !selected && arrangement === "fan";
  const place = selected
    ? SELECTED_PLACE
    : { x: 64 + otherIndex * 432, y: isTilted ? 360 : 368 };
  return {
    x: Motion.mix({ t: peeling, from: 112 + index * 18, to: place.x }),
    y: Motion.mix({ t: peeling, from: 220 + index * 12, to: place.y }),
    height: selected ? 250 : 220,
    angle: isTilted ? (otherIndex ? 2 : -2) * peeling : 0,
  };
}
