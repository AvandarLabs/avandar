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
/**
 * What a paper does on its last move, as shares of it: down to the height of
 * its slot, sideways along it, and open.
 */
const LEGS = {
  drop: { from: 0, to: 5 / 14 },
  slide: { from: 5 / 14, to: 10 / 14 },
  unfold: { from: 10 / 14, to: 1 },
} as const;
/**
 * A paper with a long way to slide sets off before it is all the way down. It
 * is down by the time the next paper moves sideways, or before it gets near
 * another. A short slide would end next to one that is still coming down.
 */
const EARLY_SLIDE = { minDistance: 60, share: 2 / 14 } as const;

type GetTravelRectOptions = {
  slot: BallotRect;
  waitingX: number;
  drop: number;
  slide: number;
  unfold: number;
};

/** A paper's place and size between its waiting place and its lane. */
function _getTravelRect({
  slot,
  waitingX,
  drop,
  slide,
  unfold,
}: Readonly<GetTravelRectOptions>): BallotRect {
  const { width, height } = FOLDED_PAPER;
  return {
    x: Motion.mix({ t: slide, from: waitingX, to: slot.x }),
    y: Motion.mix({ t: drop, from: WAITING_TOP, to: slot.y }),
    width: Motion.mix({ t: unfold, from: width, to: slot.width }),
    height: Motion.mix({ t: drop, from: height, to: slot.height }),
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
 * One paper of the count at one frame: up out of its container, down to the
 * height of its slot, along to its lane, then unfolded. Read by
 * `getBallotSceneFromFrame`.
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
  const advanceLeg = (leg: BallotSpan) => {
    return advance({
      from: Motion.mix({ t: leg.from, from, to }),
      to: Motion.mix({ t: leg.to, from, to }),
    });
  };
  const isLongSlide = Math.abs(slot.x - waitingX) >= EARLY_SLIDE.minDistance;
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
            drop: advanceLeg(LEGS.drop),
            slide: advanceLeg({
              from: LEGS.slide.from - (isLongSlide ? EARLY_SLIDE.share : 0),
              to: LEGS.slide.to,
            }),
            unfold: advanceLeg(LEGS.unfold),
          }),
    isEmerging: rise < 1,
    isSettled: frame >= to,
  };
}
