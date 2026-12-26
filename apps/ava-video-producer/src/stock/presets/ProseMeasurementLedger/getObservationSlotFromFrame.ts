import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import {
  ProseSemanticRoles,
  type ProseSemanticRole,
} from "./ProseSemanticRoles";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { SentenceGlyph } from "./getSentenceGlyphsFromInput";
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
  fragmentIndex: number;
};
type ObservationSlotArgs = Readonly<{
  input: Input;
  frame: number;
  index: number;
  motion: VideoMotion;
  glyphs: readonly SentenceGlyph[];
}>;
/** The sentence glyph x where a fragment's content starts. */
function _findFragmentOriginX({
  input,
  fragment,
  glyphs,
}: Readonly<{
  input: Input;
  fragment: Input["fragments"][number];
  glyphs: readonly SentenceGlyph[];
}>): number {
  const fragmentIndex = input.fragments.indexOf(fragment);
  const start =
    input.fragments.slice(0, fragmentIndex).reduce((total, item) => {
      return total + item.text.length;
    }, 0) + fragment.contentStart;
  const origin = glyphs.find((glyph) => {
    return glyph.end > start;
  });
  return origin ? origin.x : 52;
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

function _getRequiredFragment({
  input,
  role,
}: Readonly<{ input: Readonly<Input>; role: ProseSemanticRole }>) {
  const fragment = input.fragments.find(propEq("role", role));
  if (!fragment) {
    throw new Error(`Missing semantic role fragment: ${role}`);
  }
  return fragment;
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
  glyphs,
}: ObservationSlotArgs): GetObservationSlotFromFrameResult {
  const role = ProseSemanticRoles.values[index];
  const fragment = _getRequiredFragment({ input, role });
  const originX = _findFragmentOriginX({ input, fragment, glyphs });
  const departure = 56 + ((index + 3) % 6) * 8.5;
  const { progress, alignment, descent } = _getTravelPhases({
    frame,
    departure,
    motion,
  });
  const slotX = 52 + (index % 3) * 294;
  const slotY = 315 + Math.floor(index / 3) * 110;
  return {
    role,
    fragmentIndex: input.fragments.indexOf(fragment),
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
      from: Math.min(originX, 664),
      to: slotX + 12,
    }),
    y: Motion.mix({
      t: descent,
      from: 238,
      to: slotY + 49,
    }),
    value: fragment.text
      .slice(fragment.contentStart, fragment.contentEnd)
      .trim(),
  };
}
