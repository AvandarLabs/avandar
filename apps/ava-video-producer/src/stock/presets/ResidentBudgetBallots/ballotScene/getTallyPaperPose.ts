import { Motion } from "../../../../motion";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import {
  BALLOT_BOX,
  FOLDED_PAPER,
  SIDE_SCREEN,
  WAITING_TOP,
} from "./ballotScene.constants";
import { getSpanFromWave } from "./getBallotScheduleFromMotion";
import type { BallotEasings } from "./ballotEasings.types";
import type { BallotSchedule, BallotSpan } from "./getBallotScheduleFromMotion";
import type { BallotRect, TallyPaper } from "./getTallyPlanFromInput";

/** One ballot on its way from the box or side screen into its lane. */
export type TallyPaperPose = TallyPaper & {
  rect: BallotRect;
  /** Whether part of the paper is still inside, below the opening. */
  isEmerging: boolean;
  /** Whether the paper is in its lane, unfolded and counted. */
  isSettled: boolean;
};

/** How far below an opening a paper inside it stands. */
const INSIDE_DEPTH = 12;
/** The part of the last move a paper spends on its way, before unfolding. */
const TRAVEL_SHARE = 9 / 14;

/** A paper's place and size between its waiting place and its lane. */
function _getTravelRect({
  slot,
  waitingX,
  travel,
  unfolding,
}: Readonly<{
  slot: BallotRect;
  waitingX: number;
  travel: number;
  unfolding: number;
}>): BallotRect {
  return {
    // Across first, then down, which keeps the paper above the lanes it
    // passes and above the papers already in its own.
    x: Motion.mix({ t: 1 - (1 - travel) ** 3, from: waitingX, to: slot.x }),
    y: Motion.mix({ t: travel ** 3, from: WAITING_TOP, to: slot.y }),
    width: Motion.mix({
      t: unfolding,
      from: FOLDED_PAPER.width,
      to: slot.width,
    }),
    height: Motion.mix({
      t: Math.min(1, travel * 2),
      from: FOLDED_PAPER.height,
      to: slot.height,
    }),
  };
}

type GetTallyPaperPoseOptions = {
  frame: number;
  paper: TallyPaper;
  /** Place in the counting order. */
  index: number;
  schedule: BallotSchedule;
  easings: BallotEasings;
};

/**
 * One paper of the count at one frame: up out of its container, across and
 * down to its lane, then unfolded. Read by `getBallotSceneFromFrame`.
 */
export function getTallyPaperPose({
  frame,
  paper,
  index,
  schedule,
  easings,
}: Readonly<GetTallyPaperPoseOptions>): TallyPaperPose {
  const { slot, waitingX, ballot } = paper;
  const advance = (span: BallotSpan) => {
    return getForwardProgress({ frame, ...span, easing: easings.landing });
  };
  const { from, to } = getSpanFromWave({ wave: schedule.settle, index });
  const landsAt = Motion.mix({ t: TRAVEL_SHARE, from, to });
  const rise = advance(getSpanFromWave({ wave: schedule.extract, index }));
  const { top } = ballot.projectId === null ? SIDE_SCREEN : BALLOT_BOX;
  const waiting = {
    ...FOLDED_PAPER,
    x: waitingX,
    y: Motion.mix({ t: rise, from: top + INSIDE_DEPTH, to: WAITING_TOP }),
  };
  return {
    ...paper,
    rect:
      frame <= from
        ? waiting
        : _getTravelRect({
            slot,
            waitingX,
            travel: advance({ from, to: landsAt }),
            unfolding: advance({ from: landsAt, to }),
          }),
    isEmerging: rise < 1,
    isSettled: frame >= to,
  };
}
