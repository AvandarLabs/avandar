import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import { MEASURE_ROLES } from "./ledgerLayout.constants";
import { ProseSemanticRoles } from "./ProseSemanticRoles";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "./ProseSemanticRoles";
import { prop } from "@avandar/utils";

/** When something fades in, as `CueFadeIn` takes it. */
type FadeIn = {
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal";
};

/** When a part travels. */
export type Transfer = {
  /** The first frame it is seen beside its sentence. */
  cue: number;
  /** The most frames until it rests in its field. */
  frames: number;
};

/** The sentence, the headings and the empty fields. */
export const SETUP_CUE: FadeIn = { cue: 12, last: 27, step: "reveal" };
/** The marks, from the first one drawn to the last one finished. */
const MARKS = { cue: 30, end: 51 };
/** The frames one mark is drawn in. */
const MARK_FRAMES = 6;
/** The first part leaves the sentence. */
const TRANSFER_CUE = 53;
/** The frames a part travels alone, and as one of the three together. */
const TRAVEL = { alone: 8, together: 6 };
/** The frames set aside for the three parts of the measurement. */
const MEASURE_FRAMES = 20;
/** When each of the three leaves after the first, so none meets another. */
const MEASURE_STEPS = [0, 7, 13];
/** The frames set aside for the other parts, in their order. */
const OTHER_FRAMES = [10, 9, 9];
/** The frame the method and the review state are noted on. */
export const NOTES_CUE = 114;

/** The roles in the order the sentence names them. */
function _getReadingOrder({ fragments }: Readonly<Input>): ProseSemanticRole[] {
  return fragments
    .map(prop("role"))
    .filter(ProseSemanticRoles.isValid);
}

/** When the mark under one of the parts is drawn, by its place among them. */
export function getMarkTiming({
  index,
  motion,
}: Readonly<{ index: number; motion: VideoMotion }>): {
  cue: number;
  last: number;
  frames: number;
} {
  const cue = getStepCue({
    ...MARKS,
    index,
    numSteps: ProseSemanticRoles.values.length,
    needed: MARK_FRAMES,
    stagger: Math.max(1, motion.scaleStagger(3)),
  });
  return { cue, last: MARKS.end, frames: motion.scale(MARK_FRAMES) };
}

/**
 * When each part leaves the sentence: in reading order, with the qualifier,
 * the value and the unit one after the other as soon as the first one is due.
 */
export function getTransfers(
  input: Readonly<Input>,
): Record<ProseSemanticRole, Transfer> {
  const order = _getReadingOrder(input);
  const measures = order.filter((role) => {
    return MEASURE_ROLES.includes(role);
  });
  const others = order.filter((role) => {
    return !MEASURE_ROLES.includes(role);
  });
  const getOtherFrames = (count: number): number => {
    return OTHER_FRAMES.slice(0, count).reduce((sum, frames) => {
      return sum + frames;
    }, 0);
  };
  const numBefore = order.indexOf(measures[0]);
  const cues = order.map((role): [ProseSemanticRole, Transfer] => {
    const step = measures.indexOf(role);
    if (step >= 0) {
      const cue =
        TRANSFER_CUE + getOtherFrames(numBefore) + MEASURE_STEPS[step];
      return [role, { cue, frames: TRAVEL.together }];
    }
    const index = others.indexOf(role);
    const cue =
      TRANSFER_CUE +
      getOtherFrames(index) +
      (index >= numBefore ? MEASURE_FRAMES : 0);
    return [role, { cue, frames: TRAVEL.alone }];
  });
  return Object.fromEntries(cues) as Record<ProseSemanticRole, Transfer>;
}

/** When the frame around the measurement answers the last of its parts. */
export function getGroupTransfer(input: Readonly<Input>): Transfer {
  const transfers = getTransfers(input);
  const arrival = Math.max(
    ...MEASURE_ROLES.map((role) => {
      return transfers[role].cue + transfers[role].frames;
    }),
  );
  return { cue: arrival - 1, frames: 1 };
}
