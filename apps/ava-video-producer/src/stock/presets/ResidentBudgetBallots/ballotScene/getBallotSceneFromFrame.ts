import { propEq } from "@avandar/utils";
import { getForwardProgress } from "../../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getBallotScheduleFromMotion } from "./getBallotScheduleFromMotion";
import { getResidentPose, type ResidentPose } from "./getResidentPose";
import { getTallyPaperPose, type TallyPaperPose } from "./getTallyPaperPose";
import { getTallyPlanFromInput } from "./getTallyPlanFromInput";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../ResidentBudgetBallots.schema";
import type { BallotEasings } from "./ballotEasings.types";
import type { BallotSchedule } from "./getBallotScheduleFromMotion";
import type { TallyLane } from "./getTallyPlanFromInput";

/** A lane and the papers counted in it so far. */
export type TallyLaneState = TallyLane & { count: number };

/** The box and the side screen, which leave together before the count. */
type ContainerPose = {
  /** 0 with the lid down, 1 with the box open. */
  lid: number;
  boxOpacity: number;
  /** Undefined when nobody abstains. */
  sideScreenOpacity: number | undefined;
};

/** Everything the ballots draw at one frame. */
export type BallotScene = ContainerPose & {
  residents: ResidentPose[];
  papers: TallyPaperPose[];
  lanes: TallyLaneState[];
  /** Bare canvas between the closest two papers of a lane. */
  slotGap: number;
};

/** A box nobody casts into keeps its lid down and stays where it is. */
function _getContainerPose({
  frame,
  ballots,
  schedule,
  easings,
}: Readonly<{
  frame: number;
  ballots: Input["ballots"];
  schedule: BallotSchedule;
  easings: BallotEasings;
}>): ContainerPose {
  const numAbstained = ballots.filter(propEq("projectId", null)).length;
  const presence =
    1 - getForwardProgress({ frame, ...schedule.clear, easing: easings.exit });
  const sideScreenOpacity = numAbstained > 0 ? presence : undefined;
  return numAbstained === ballots.length
    ? { lid: 0, boxOpacity: 1, sideScreenOpacity }
    : {
        lid: getForwardProgress({
          frame,
          ...schedule.open,
          easing: easings.landing,
        }),
        boxOpacity: presence,
        sideScreenOpacity,
      };
}

/**
 * The whole count at one frame. Residents cast in their own order and papers
 * come out in the order of `getTallyPlanFromInput`, and nothing in the scene
 * connects the two. Every component of `ResidentBudgetBallots` draws from
 * this value, so none of them keeps a clock of its own.
 */
export function getBallotSceneFromFrame({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Pick<Input, "projects" | "ballots" | "tallyArrangement">;
  motion: VideoMotion;
}>): BallotScene {
  const { ballots } = input;
  const numPapers = ballots.length;
  const schedule = getBallotScheduleFromMotion({ motion, numPapers });
  const easings: BallotEasings = {
    landing: getLandingEasingFromCurve(motion.travel.easing),
    entrance: motion.entrance.easing,
    exit: motion.exit.easing,
  };
  const plan = getTallyPlanFromInput(input);
  const papers =
    frame < schedule.sealedAt
      ? []
      : plan.papers.map((paper, index) => {
          return getTallyPaperPose({ frame, paper, index, schedule, easings });
        });
  return {
    ..._getContainerPose({ frame, ballots, schedule, easings }),
    residents: ballots.map((_, index) => {
      return getResidentPose({ frame, index, ballots, schedule, easings });
    }),
    papers,
    lanes: plan.lanes.map((lane, laneIndex) => {
      const landed = papers.filter((paper) => {
        return paper.isSettled && paper.laneIndex === laneIndex;
      });
      return { ...lane, count: landed.length };
    }),
    slotGap: plan.slotGap,
  };
}
