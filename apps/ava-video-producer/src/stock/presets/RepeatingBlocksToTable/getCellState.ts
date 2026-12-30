import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getFieldTurn, getSectionTurn } from "./extractionCueHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** What a cell shows on a frame. */
export type CellState = {
  /** How much of its value is there, from 0 to 1. */
  opacity: number;
  /** Whether it is lit up together with the line its value stands on. */
  isLit: boolean;
};

type StateOptions = {
  frame: number;
  motion: Pick<VideoMotion, "press" | "reveal">;
  blockIndex: number;
  fieldIndex: number;
  numBlocks: number;
  numFields: number;
  /** Whether values travel. Otherwise both of their ends light up. */
  isTraveling: boolean;
};

/**
 * What a cell shows on a frame. A value that travels is in its cell from the
 * frame it lands on. Any other one appears there while both ends are lit.
 */
export function getCellState({
  frame,
  motion,
  blockIndex,
  fieldIndex,
  numBlocks,
  numFields,
  isTraveling,
}: Readonly<StateOptions>): CellState {
  const turn = getSectionTurn({ index: blockIndex, numBlocks });
  if (isTraveling) {
    return { opacity: frame >= turn.last ? 1 : 0, isLit: false };
  }
  const { from, last } = getFieldTurn({ turn, index: fieldIndex, numFields });
  return {
    opacity: getCueProgress({
      frame,
      cue: from,
      frames: motion.press.duration,
      last,
      easing: motion.reveal.easing,
    }),
    isLit: frame >= from && frame < last + 1,
  };
}
