import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { PICKER_CUES } from "./pickerCues.constants";
import { getPickerTripsFromInput } from "./pickerTripHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { Input } from "./GroupedValuePicker.schema";
import type { PickerTrip } from "./pickerTripHelpers";

type Params = {
  input: Input;
  index: number;
  frame: number;
  groups: readonly PickerValueGroup[];
  motion: VideoMotion;
};
/** One copy of a recorded value, by its text's baseline. */
type GetPickerCopyFromFrameResult = {
  id: string;
  text: string;
  x: number;
  y: number;
  /** The top edge of its card. */
  top: number;
  height: number;
  opacity: number;
};
/** Frames a copy takes to appear. */
const APPEAR_FRAMES = 3;
/** When a calculation's copies fold away into the formula, and how fast. */
const FOLD = { cue: 100, frames: 5, last: 107 };
/** The text of a copy inside its card. */
const TEXT_PLACE = { x: 3, y: 14, missingY: 13 };
/** The first card of the row of records and the way to the next. */
const RECORD = { pitch: 144, height: 34 };
const NUMERIC_START = { x: 53, y: 210 };
const MISSING_START = { x: 165, y: 166 };

/** Samples the copy appearance and its optional fold into the formula. */
function _getPickerCopyOpacityFromFrame({
  frame,
  motion,
  isMode,
}: Readonly<{ frame: number; motion: VideoMotion; isMode: boolean }>): number {
  const appeared = getCueProgress({
    frame,
    cue: PICKER_CUES.copies,
    frames: motion.scale(APPEAR_FRAMES),
    last: PICKER_CUES.copies + APPEAR_FRAMES,
    easing: motion.reveal.easing,
  });
  if (isMode) {
    return appeared;
  }
  const folded = getSteadyProgress({
    frame,
    from: FOLD.cue,
    to: Math.min(FOLD.cue + motion.scale(FOLD.frames), FOLD.last),
    easing: motion.exit.easing,
  });
  return appeared * (1 - folded);
}

/** The card of a copy on its way: down, across, and into its place. */
function _getCardFromTrip({
  trip: { x, y, laneY, lift, cross, land },
  start,
  frame,
  motion,
}: Readonly<{
  trip: PickerTrip;
  start: Readonly<{ x: number; y: number }>;
  frame: number;
  motion: VideoMotion;
}>): { x: number; y: number } {
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const [lifted, crossed, landed] = [lift, cross, land].map((leg) => {
    return getForwardProgress({ frame, ...leg, easing });
  });
  return {
    x: Motion.mix({ t: crossed, from: start.x, to: x }),
    y:
      Motion.mix({ t: lifted, from: start.y, to: laneY }) +
      (y - laneY) * landed,
  };
}

/** Value-bearing copies depart vertically, then fold into their exact bay. */
export function getPickerCopyFromFrame({
  input,
  index,
  frame,
  groups,
  motion,
}: Readonly<Params>): GetPickerCopyFromFrameResult | undefined {
  const observation = input.observations[index];
  const isMissing = observation.value === null;
  const trip = getPickerTripsFromInput({ input, groups, motion }).find(
    propEq("index", index),
  );
  if (!trip) {
    return undefined;
  }
  const { x, y } = isMissing ? MISSING_START : NUMERIC_START;
  const card = _getCardFromTrip({
    trip,
    start: { x: x + index * RECORD.pitch, y },
    frame,
    motion,
  });
  return {
    id: observation.id,
    text: isMissing ? "∅" : String(observation.value),
    x: card.x + TEXT_PLACE.x,
    y: card.y + (isMissing ? TEXT_PLACE.missingY : TEXT_PLACE.y),
    top: card.y,
    height: Math.min(RECORD.height, trip.height),
    opacity: _getPickerCopyOpacityFromFrame({
      frame,
      motion,
      isMode: input.rule === "most-frequent",
    }),
  };
}
