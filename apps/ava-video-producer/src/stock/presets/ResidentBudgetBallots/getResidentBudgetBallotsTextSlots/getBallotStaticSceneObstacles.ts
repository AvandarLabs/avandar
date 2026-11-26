import {
  BALLOT_UNIT_HALF_STROKE,
  type BallotFramePose,
  type BallotMotionKind,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import {
  getBallotBoxObstacles,
  getBallotResidentObstacles,
  getProjectSymbolObstacles,
} from "./getBallotSlotHelpers";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ResidentBudgetBallots.schema";
import type { BallotObstacle } from "./clearBallotObstacleBands";

function _getPaperBoxesAtPose(
  pose: Readonly<BallotFramePose>,
): BallotObstacle[] {
  return pose.papers.map((paper) => {
    const moves: readonly BallotMotionKind[] =
      paper.cast !== 0 || paper.lift !== 0 || paper.unfold !== 0
        ? ["travel"]
        : [];
    return {
      shape: "box",
      box: {
        xMin: paper.x - BALLOT_UNIT_HALF_STROKE,
        xMax: paper.x + paper.width + BALLOT_UNIT_HALF_STROKE,
        yMin: paper.y - BALLOT_UNIT_HALF_STROKE,
        yMax: paper.y + paper.height + BALLOT_UNIT_HALF_STROKE,
      },
      kind: "box",
      motions: moves,
    };
  });
}

function _getPoseObstaclesForStaticSlots(
  input: Readonly<Input>,
  pose: Readonly<BallotFramePose>,
  metrics: Readonly<BallotThemeMetrics>,
  tallyBands: readonly StockSlotLineBox[],
): BallotObstacle[] {
  const columnWidth = 864 / (input.projects.length + 1);
  const exitMotions: readonly BallotMotionKind[] =
    pose.exitProgress !== 0 ? ["exit"] : [];
  const symbols = input.projects.flatMap((project, index) => {
    return getProjectSymbolObstacles(
      project.symbol,
      48 + index * columnWidth + 30,
      191 + pose.displayOffset,
      metrics.emphasisHalf,
      exitMotions,
    );
  });
  const shiftedTally: BallotObstacle[] = tallyBands.map((band) => {
    return {
      shape: "box",
      box: {
        xMin: band.xMin,
        xMax: band.xMax,
        yMin: band.yMin + pose.displayOffset,
        yMax: band.yMax + pose.displayOffset,
      },
      kind: "static",
      motions: exitMotions,
    };
  });
  return [
    ...getBallotResidentObstacles(pose, metrics),
    ...getBallotBoxObstacles(pose, metrics),
    ..._getPaperBoxesAtPose(pose),
    ...symbols,
    ...shiftedTally,
  ];
}

/** Returns all frame-sampled world obstacles for static header/footer slots. */
export function getBallotStaticSceneObstacles(
  input: Readonly<Input>,
  timeline: readonly BallotFramePose[],
  metrics: Readonly<BallotThemeMetrics>,
  tallyBands: readonly StockSlotLineBox[],
): BallotObstacle[] {
  return timeline.flatMap((pose) => {
    return _getPoseObstaclesForStaticSlots(input, pose, metrics, tallyBands);
  });
}
