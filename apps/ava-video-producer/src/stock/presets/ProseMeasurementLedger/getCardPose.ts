import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import {
  FIELD_PADDING,
  type LedgerColumns,
  type Point,
  ROW_Y,
} from "./ledgerLayout.constants";
import { SENTENCE_WIDTH, SENTENCE_X } from "./sentenceLayout";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Transfer } from "./ledgerScheduleHelpers";
import type { ProseSemanticRole } from "./ProseSemanticRoles";

/** The most frames a card takes to show beside its word. */
const APPEAR_FRAMES = 2;

/** The place of a card and how solid it is. */
export type CardPose = Point & {
  /** From 0 to 1. */
  opacity: number;
  /** Whether it is still on its way. */
  isMoving: boolean;
};

type GetCardPoseOptions = {
  frame: number;
  /** The field the card drops into. */
  column: LedgerColumns[ProseSemanticRole];
  /** The left side of the word and the height the card shows at. */
  start: Point;
  transfer: Transfer;
  motion: VideoMotion;
};

/**
 * Where a card is: it shows under its word, moves over its column and drops
 * into it. It never moves sideways as low as the fields are.
 */
export function getCardPose({
  frame,
  column,
  start: { x, y },
  transfer: { cue, frames },
  motion,
}: Readonly<GetCardPoseOptions>): CardPose {
  const half = Math.min(frames / 2, motion.scale(frames / 2));
  const { easing } = motion.travel;
  const [along, down] = [cue, cue + half].map((from) => {
    const last = from + half;
    return getCueProgress({ frame, cue: from, frames: half, last, easing });
  });
  const right = SENTENCE_X + SENTENCE_WIDTH - column.width;
  const from = Math.min(right, Math.max(SENTENCE_X, x - FIELD_PADDING));
  return {
    x: Motion.mix({ t: along, from, to: column.x }),
    y: Motion.mix({ t: down, from: y, to: ROW_Y }),
    isMoving: down < 1,
    opacity: getCueProgress({
      ...{ frame, cue, frames: motion.scale(APPEAR_FRAMES) },
      last: cue + APPEAR_FRAMES,
      easing: motion.reveal.easing,
    }),
  };
}
