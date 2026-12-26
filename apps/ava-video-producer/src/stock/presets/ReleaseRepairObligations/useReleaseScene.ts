import { Motion } from "../../../motion";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ANSWER, getReleaseSchedule } from "./getReleaseSchedule";
import { isOpenFollowUp } from "./getVisibleReleaseIssueRowsFromInput";
import { DOCKED_X, PAGE } from "./releaseLayout.constants";
import {
  MARK_TO_BASELINE,
  usePageLayout,
  type PageWords,
} from "./usePageLayout";
import type { NumberedIssue } from "./getVisibleReleaseIssueRowsFromInput";
import type { Input } from "./ReleaseRepairObligations.schema";

/** An open point in the list, and how high its mark hangs on the page. */
export type FollowUp = NumberedIssue & { pageY: number };

/** The picture on one frame. */
export type ReleaseScene = {
  /** Whether an open point keeps the page here, shown or not. */
  isHeld: boolean;
  /** The left side of the page. */
  artifactX: number;
  pageWords: PageWords[];
  followUps: FollowUp[];
  /** How far the lines have gone again, from 0 to 1. */
  linesExit: number;
  /** How much larger the marks of the list are while they answer. */
  markScale: number;
};

/** How much larger a mark gets at most. */
const SWELL = 0.16;

/** The marks swell once when the page has arrived, and are as before then. */
function _getMarkScale(frame: number): number {
  const progress = (frame - ANSWER.from) / (ANSWER.to - ANSWER.from);
  return progress <= 0 || progress >= 1
    ? 1
    : 1 + SWELL * Math.sin(Math.PI * progress);
}

/** Reads the decision, the page's place and its layout for one frame. */
export function useReleaseScene({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): ReleaseScene {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const pageWords = usePageLayout(input);
  const { linesExit, travel } = getReleaseSchedule(motion);
  const isHeld = input.issues.some(({ state, releaseRole }) => {
    return state === "open" && releaseRole === "blocking";
  });
  const { easing } = motion.travel;
  return {
    isHeld,
    artifactX: Motion.mix({
      t: isHeld ? 0 : getSteadyProgress({ frame, ...travel, easing }),
      from: PAGE.x,
      to: DOCKED_X,
    }),
    pageWords,
    followUps: pageWords.flatMap(({ row, baseline }) => {
      return row && isOpenFollowUp(row.issue)
        ? [{ ...row, pageY: baseline - MARK_TO_BASELINE }]
        : [];
    }),
    linesExit: getSteadyProgress({ frame, ...linesExit, easing }),
    markScale: isHeld ? 1 : _getMarkScale(frame),
  };
}
