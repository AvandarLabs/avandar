import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  type BallotFramePose,
  type BallotMotionKind,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import {
  clearBallotObstacleBands,
  doesBallotCategoryContribute,
  doesBallotMotionStrictlyTighten,
  type BallotObstacle,
} from "./clearBallotObstacleBands";
import { getBallotPolylinePolygons } from "./getBallotPolylinePolygons";
import {
  createBallotBaseSlot,
  createBallotHandObstacles,
  getBallotBoxObstacles,
  getBallotPaperInset,
  getBallotSlotLineBands,
  getProjectSymbolObstacles,
  isBlankBallotSlot,
} from "./getBallotSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ResidentBudgetBallots.schema";

/** Shared context for Resident Budget Ballots paper slot clearing. */
export type BallotPaperContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: BallotThemeMetrics;
  timeline: readonly BallotFramePose[];
};

type PaperDiagnosticInput = Readonly<{
  index: number;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  inner: StockTextRectangle;
  bands: readonly StockSlotLineBox[];
  obstacles: readonly BallotObstacle[];
  theme: ResolvedVideoTheme;
}>;

const PAPER_MOTION_KINDS: readonly BallotMotionKind[] = [
  "travel",
  "exit",
  "entrance",
];

function _getLaterPaperObstacles(
  paperIndex: number,
  pose: Readonly<BallotFramePose>,
  emphasisHalf: number,
): BallotObstacle[] {
  return pose.papers.slice(paperIndex + 1).flatMap((paper) => {
    const moveMotions: readonly BallotMotionKind[] =
      paper.cast !== 0 || paper.lift !== 0 || paper.unfold !== 0
        ? ["travel"]
        : [];
    const card: BallotObstacle = {
      shape: "box",
      box: {
        xMin: paper.x - BALLOT_UNIT_HALF_STROKE,
        xMax: paper.x + paper.width + BALLOT_UNIT_HALF_STROKE,
        yMin: paper.y - BALLOT_UNIT_HALF_STROKE,
        yMax: paper.y + paper.height + BALLOT_UNIT_HALF_STROKE,
      },
      kind: "box",
      motions: moveMotions,
    };
    const mark =
      paper.markOpacity > 0
        ? getBallotPolylinePolygons({
            points: [
              { x: paper.x + 6, y: paper.y + 8 },
              { x: paper.x + 10, y: paper.y + 12 },
              { x: paper.x + 16, y: paper.y + 5 },
            ],
            halfStroke: BALLOT_UNIT_HALF_STROKE,
            kind: "shape",
            motions: [...moveMotions, "entrance"],
          })
        : [];
    const hand = createBallotHandObstacles(paper, emphasisHalf);
    return [card, ...mark, ...hand];
  });
}

function _getForegroundObstaclesAtPose(
  paperIndex: number,
  pose: Readonly<BallotFramePose>,
  tallyBands: readonly StockSlotLineBox[],
  context: Readonly<BallotPaperContext>,
): BallotObstacle[] {
  const columnWidth = 864 / (context.input.projects.length + 1);
  const exitMotions: readonly BallotMotionKind[] =
    pose.exitProgress !== 0 ? ["exit"] : [];
  const symbols = context.input.projects.flatMap((project, projectIndex) => {
    return getProjectSymbolObstacles(
      project.symbol,
      48 + projectIndex * columnWidth + 30,
      191 + pose.displayOffset,
      context.metrics.emphasisHalf,
      exitMotions,
    );
  });
  const shiftedTallyText: BallotObstacle[] = tallyBands.map((band) => {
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
    ..._getLaterPaperObstacles(paperIndex, pose, context.metrics.emphasisHalf),
    ...getBallotBoxObstacles(pose, context.metrics),
    ...symbols,
    ...shiftedTallyText,
  ];
}

function _getPaperInnerBounds(
  slot: Readonly<WrappedTextSlot>,
  settled: Readonly<StockTextRectangle>,
  paperRadius: number,
): StockTextRectangle {
  const inset = getBallotPaperInset(slot, {
    width: settled.width,
    height: settled.height,
    radius: paperRadius,
    top: settled.y,
  });
  return {
    x: settled.x + BALLOT_UNIT_HALF_STROKE + inset,
    y: settled.y + BALLOT_UNIT_HALF_STROKE,
    width: Math.max(
      0.01,
      settled.width - 2 * (BALLOT_UNIT_HALF_STROKE + inset),
    ),
    height: Math.max(0.01, settled.height - 2 * BALLOT_UNIT_HALF_STROKE),
  };
}

function _getActivePaperMotions(
  input: PaperDiagnosticInput,
): BallotMotionKind[] {
  const active = PAPER_MOTION_KINDS.filter((kind) => {
    const withoutKind = getIntersectedStockBounds(
      clearBallotObstacleBands(
        input.bands,
        input.baseRect,
        input.obstacles.filter((item) => {
          return !item.motions.some((motion) => {
            return motion === kind;
          });
        }),
      ),
      input.inner,
    );
    return doesBallotMotionStrictlyTighten(withoutKind, input.allRect);
  });
  return [...new Set(["travel" as const, ...active])];
}

function _getPaperDiagnostic(
  input: PaperDiagnosticInput,
): ReturnType<typeof getBallotSlotDiagnostic> {
  const { index, baseRect, allRect, inner, bands, obstacles, theme } = input;
  const boxRect = getIntersectedStockBounds(
    clearBallotObstacleBands(
      bands,
      baseRect,
      obstacles.filter((item) => {
        return item.kind === "box";
      }),
    ),
    inner,
  );
  const shapeRect = clearBallotObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "shape";
    }),
  );
  const motionKinds = _getActivePaperMotions(input);
  return getBallotSlotDiagnostic({
    theme,
    boxNeighbor: doesBallotCategoryContribute(baseRect, allRect, boxRect)
      ? createBallotNeighbor(`ballots.${index}.paper`, "sketch.box")
      : undefined,
    shapeNeighbor: doesBallotCategoryContribute(baseRect, allRect, shapeRect)
      ? createBallotNeighbor(`ballots.${index}.mark`, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor: createBallotNeighbor(
      `ballots.${index}.unfold`,
      `motion.${motionKinds[0]}.easing`,
    ),
  });
}

/** Declares un-cleared unfolded ballot paper slots when mounted on 0..179. */
export function getBallotPaperBaseSlots(
  context: Readonly<BallotPaperContext>,
): WrappedTextSlot[] {
  return context.input.ballots.flatMap((ballot, index) => {
    const firstUnfolded = context.timeline.find((pose) => {
      return pose.papers[index].unfold === 1;
    });
    if (!firstUnfolded) {
      return [];
    }
    const settled = firstUnfolded.papers[index];
    return [
      createBallotBaseSlot(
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
      ),
    ];
  });
}

/** Clears one mounted ballot paper slot post-clearance with attribution. */
export function clearBallotPaperSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  tallyBands: readonly StockSlotLineBox[],
  context: Readonly<BallotPaperContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const unfoldedPoses = context.timeline.filter((pose) => {
    return pose.papers[index].unfold === 1;
  });
  if (isBlankBallotSlot(slot) || unfoldedPoses.length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const settled = unfoldedPoses[0].papers[index];
  const inner = _getPaperInnerBounds(
    slot,
    settled,
    context.metrics.paperRadius,
  );
  const bands = getBallotSlotLineBands(slot);
  const obstacles = unfoldedPoses.flatMap((pose) => {
    return _getForegroundObstaclesAtPose(index, pose, tallyBands, context);
  });
  const allRect = getIntersectedStockBounds(
    clearBallotObstacleBands(bands, baseRect, obstacles),
    inner,
  );
  const diagnostic = _getPaperDiagnostic({
    index,
    baseRect,
    allRect,
    inner,
    bands,
    obstacles,
    theme: context.theme,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
