import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  type BallotFramePose,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import {
  ballotRectangleToEdges,
  createBallotBaseSlot,
  getBallotBoxObstacles,
  getBallotPaperInset,
  getBallotSlotLineBands,
  getProjectSymbolObstacle,
} from "./getBallotSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ResidentBudgetBallots.schema";

type BallotPaperContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: BallotThemeMetrics;
  timeline: readonly BallotFramePose[];
};

function _getForegroundObstacles(
  paperIndex: number,
  pose: Readonly<BallotFramePose>,
  context: Readonly<BallotPaperContext>,
): StockObstacleBox[] {
  const columnWidth = 864 / (context.input.projects.length + 1);
  const laterPapers: StockObstacleBox[] = pose.papers
    .slice(paperIndex + 1)
    .map((paper) => {
      return {
        xMin: paper.x - BALLOT_UNIT_HALF_STROKE,
        xMax: paper.x + paper.width + BALLOT_UNIT_HALF_STROKE,
        yMin: paper.y - BALLOT_UNIT_HALF_STROKE,
        yMax: paper.y + paper.height + BALLOT_UNIT_HALF_STROKE,
      };
    });
  const symbols: StockObstacleBox[] = context.input.projects.map(
    (project, projectIndex) => {
      return getProjectSymbolObstacle(
        project.symbol,
        48 + projectIndex * columnWidth + 30,
        191 + pose.displayOffset,
        context.metrics.emphasisHalf,
      );
    },
  );
  return [
    ...laterPapers,
    ...getBallotBoxObstacles(pose, context.metrics),
    ...symbols,
  ];
}

function _getPaperInnerBounds(
  slot: WrappedTextSlot,
  settled: Readonly<{ x: number; y: number; width: number; height: number }>,
  paperRadius: number,
): StockTextRectangle {
  const inset = getBallotPaperInset(slot, {
    width: settled.width,
    height: settled.height,
    radius: paperRadius,
    top: settled.y,
  });
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: settled.x + BALLOT_UNIT_HALF_STROKE + inset,
    y: settled.y + BALLOT_UNIT_HALF_STROKE,
    width: Math.max(
      0.01,
      settled.width - 2 * (BALLOT_UNIT_HALF_STROKE + inset),
    ),
    height: Math.max(0.01, settled.height - 2 * BALLOT_UNIT_HALF_STROKE),
  });
}

function _createMountedPaperSlot(
  index: number,
  unfoldedPoses: readonly BallotFramePose[],
  context: Readonly<BallotPaperContext>,
): WrappedTextSlot {
  const ballot = context.input.ballots[index];
  const settled = unfoldedPoses[0].papers[index];
  const base = createBallotBaseSlot(
    {
      fieldPath: ["ballots", index, "id"],
      text: ballot.id,
      x: settled.x + 7,
      y: settled.y + 12,
      width: settled.width - 14,
      fontSize: 12,
      maxLines: context.input.tallyArrangement === "rows" ? 3 : 2,
    },
    context.theme,
    getBallotSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createBallotNeighbor(`ballots.${index}.paper`, "sketch.box"),
      shapeNeighbor: createBallotNeighbor(
        `ballots.${index}.mark`,
        "sketch.shape",
      ),
      motionKinds: ["travel", "exit"],
      motionNeighbor: createBallotNeighbor(
        `ballots.${index}.unfold`,
        "motion.travel.easing",
      ),
    }),
  );
  const inner = _getPaperInnerBounds(
    base,
    settled,
    context.metrics.paperRadius,
  );
  const bands = getBallotSlotLineBands(base);
  const availableBounds = unfoldedPoses.reduce<StockTextRectangle>(
    (bounds, pose) => {
      const poseBounds = getBoundsClearedOfObstacles({
        bands,
        initial: ballotRectangleToEdges(inner),
        obstacles: _getForegroundObstacles(index, pose, context),
      });
      return getIntersectedStockBounds(bounds, poseBounds);
    },
    inner,
  );
  return { ...base, availableBounds };
}

/** Declares unfolded ballot paper slots when mounted on frames 0..179. */
export function getBallotPaperSlots(
  context: Readonly<BallotPaperContext>,
): WrappedTextSlot[] {
  return context.input.ballots.flatMap((_ballot, index) => {
    const unfoldedPoses = context.timeline.filter((pose) => {
      return pose.papers[index].unfold === 1;
    });
    if (unfoldedPoses.length === 0) {
      return [];
    }
    return [_createMountedPaperSlot(index, unfoldedPoses, context)];
  });
}
