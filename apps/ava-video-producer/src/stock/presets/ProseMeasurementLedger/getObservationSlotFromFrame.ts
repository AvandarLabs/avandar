import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { getSentenceGlyphsFromInput } from "./getSentenceGlyphsFromInput";
import {
  OBSERVATION_TEXT_INSET_X,
  OBSERVATION_VALUE_OFFSET_Y,
  SENTENCE_X,
  TRAVEL_ORIGIN_MAX_X,
  TRAVEL_ORIGIN_Y,
  getProseObservationBoxOrigin,
} from "./ProseLedgerTextGeometry";
import {
  ProseSemanticRoles,
  type ProseSemanticRole,
} from "./ProseSemanticRoles";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./ProseMeasurementLedger.schema";

/** Data for getObservationSlotFromFrame. */
type GetObservationSlotFromFrameResult = {
  role: ProseSemanticRole;
  progress: number;
  slotX: number;
  slotY: number;
  departure: number;
  opacity: number;
  captionOpacity: number;
  movingCaptionOpacity: number;
  x: number;
  y: number;
  value: string;
};
type ObservationSlotArgs = Readonly<{
  input: Input;
  frame: number;
  index: number;
  motion: VideoMotion;
  theme?: ResolvedVideoTheme;
}>;
/** The sentence glyph x where a fragment's content starts. */
function _findFragmentOriginX({
  input,
  fragment,
  theme,
}: Readonly<{
  input: Input;
  fragment: Input["fragments"][number];
  theme?: ResolvedVideoTheme;
}>): number {
  const fragmentIndex = input.fragments.indexOf(fragment);
  const start =
    input.fragments.slice(0, fragmentIndex).reduce((total, item) => {
      return total + item.text.length;
    }, 0) + fragment.contentStart;
  const origin = getSentenceGlyphsFromInput(input, theme).find((glyph) => {
    return glyph.end > start;
  });
  return origin ? origin.x : SENTENCE_X;
}
/** The fragment's overall travel, its alignment, and its descent, 0 to 1. */
function _getTravelPhases({
  frame,
  departure,
  motion,
}: Readonly<{
  frame: number;
  departure: number;
  motion: VideoMotion;
}>) {
  return {
    progress: motion.ramp(frame, departure, motion.whip, motion.travel.easing),
    alignment: motion.ramp(
      frame,
      departure,
      motion.scale(3),
      motion.travel.easing,
    ),
    descent: motion.ramp(
      frame,
      departure + 3,
      motion.scale(5),
      motion.travel.easing,
    ),
  };
}

/**
 * Exact derived text travels through a clear rail before its destination
 * column.
 */
export function getObservationSlotFromFrame({
  input,
  frame,
  index,
  motion,
  theme,
}: ObservationSlotArgs): GetObservationSlotFromFrameResult {
  const role = ProseSemanticRoles.values[index];
  const fragment = input.fragments.find(propEq("role", role));
  if (!fragment) {
    throw new Error(`Missing semantic role fragment: ${role}`);
  }
  const originX = _findFragmentOriginX({ input, fragment, theme });
  const departure = 56 + ((index + 3) % 6) * 8.5;
  const { progress, alignment, descent } = _getTravelPhases({
    frame,
    departure,
    motion,
  });
  const { x: slotX, y: slotY } = getProseObservationBoxOrigin(index);
  return {
    role,
    progress,
    slotX,
    slotY,
    departure,
    opacity: motion.ramp(frame, departure, motion.scale(1)),
    captionOpacity: motion.ramp(frame, departure + 8, motion.scale(2)),
    movingCaptionOpacity:
      1 - motion.ramp(frame, departure + 7, motion.scale(1)),
    x: Motion.mix({
      t: alignment,
      from: Math.min(originX, TRAVEL_ORIGIN_MAX_X),
      to: slotX + OBSERVATION_TEXT_INSET_X,
    }),
    y: Motion.mix({
      t: descent,
      from: TRAVEL_ORIGIN_Y,
      to: slotY + OBSERVATION_VALUE_OFFSET_Y,
    }),
    value: fragment.text
      .slice(fragment.contentStart, fragment.contentEnd)
      .trim(),
  };
}
