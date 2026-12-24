import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./RecipientConfirmedHandover.schema";

type HandoverSelection = {
  contentIndex: number;
  unitIndex: number;
  reach: number;
  move: number;
  dock: number;
  release: number;
};

/** Opening and comparison cues for the shelf, mat and receipt. */
export const HANDOVER_OPEN = 12;
/** Frame when the shelf label switches to the retained goods. */
export const HANDOVER_COMPARE = 93;

/** The recipient handles one unit per window, in authored row order. */
export function getHandoverSchedule(input: Input): HandoverSelection[] {
  return input.contents
    .flatMap((content, contentIndex) => {
      return Array.from({ length: content.selectedUnits }, (_, unitIndex) => {
        return { contentIndex, unitIndex };
      });
    })
    .map((unit, ordinal) => {
      const reach = 33 + ordinal * 12;
      return {
        ...unit,
        reach,
        move: reach + 2,
        dock: reach + 9,
        release: reach + 12,
      };
    });
}

/** Contains the themed travel curve within the current reach or carry. */
export function getHandoverTravel({
  frame,
  from,
  to,
  easing,
}: Readonly<{
  frame: number;
  from: number;
  to: number;
  easing: VideoMotion["travel"]["easing"];
}>): number {
  if (frame <= from) {
    return 0;
  }
  if (frame >= to) {
    return 1;
  }
  return getSteadyProgress({
    frame,
    from,
    to,
    easing: getLandingEasingFromCurve(easing),
  });
}
