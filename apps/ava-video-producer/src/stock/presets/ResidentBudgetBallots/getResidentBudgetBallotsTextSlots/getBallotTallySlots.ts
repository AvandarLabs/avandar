import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  RESIDENT_BALLOTS_ITEM,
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
import {
  createBallotBaseSlot,
  getBallotBoxObstacles,
  getBallotResidentObstacles,
  getBallotSlotLineBands,
  getProjectSymbolObstacles,
  isBlankBallotSlot,
  shiftBallotObstacleY,
} from "./getBallotSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ResidentBudgetBallots.schema";

/** Shared context for Resident Budget Ballots tally slot clearing. */
export type BallotTallyContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: BallotThemeMetrics;
  timeline: readonly BallotFramePose[];
};

type TallyDiagnosticInput = Readonly<{
  poseCanvasBase: StockTextRectangle;
  allRect: StockTextRectangle;
  bands: readonly StockSlotLineBox[];
  obstacles: readonly BallotObstacle[];
  theme: ResolvedVideoTheme;
}>;

const TALLY_MOTION_KINDS: readonly BallotMotionKind[] = ["exit", "travel"];

function _getWorldObstaclesAtPose(
  pose: Readonly<BallotFramePose>,
  staticTextBands: readonly StockSlotLineBox[],
  context: Readonly<BallotTallyContext>,
): BallotObstacle[] {
  const papers: BallotObstacle[] = pose.papers.map((paper) => {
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
  const staticText: BallotObstacle[] = staticTextBands.map((band) => {
    return { shape: "box", box: band, kind: "static", motions: [] };
  });
  return [
    ...getBallotBoxObstacles(pose, context.metrics),
    ...getBallotResidentObstacles(pose, context.metrics),
    ...papers,
    ...staticText,
  ];
}

function _getTallyPoseCanvasBase(
  baseRect: Readonly<StockTextRectangle>,
  timeline: readonly BallotFramePose[],
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((bounds, pose) => {
    return getIntersectedStockBounds(bounds, {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - pose.displayOffset,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}

function _createTallyBaseForColumn(
  columnIndex: number,
  columnWidth: number,
  project: Input["projects"][number] | null,
  context: Readonly<BallotTallyContext>,
): TextSlot[] {
  const colX = 48 + columnIndex * columnWidth;
  const labelField = project
    ? (["projects", columnIndex, "label"] as const)
    : (["labels", "abstained"] as const);
  const labelSlot: WrappedTextSlot = createBallotBaseSlot(
    {
      fieldPath: labelField,
      text: project ? project.label : context.input.labels.abstained,
      x: colX,
      y: 224,
      width: columnWidth - 16,
      fontSize: 14,
      maxLines: 4,
    },
    context.theme,
  );
  if (!context.input.showTotals) {
    return [labelSlot];
  }
  const total = context.input.ballots.filter((ballot) => {
    return ballot.projectId === (project?.id ?? null);
  }).length;
  const totalField = project
    ? (["projects", columnIndex, "total"] as const)
    : (["abstained", "total"] as const);
  const totalSlot: SingleLineTextSlot = getStockRawSlot(context.theme, {
    item: RESIDENT_BALLOTS_ITEM,
    slotId: totalField.join("."),
    fieldPath: totalField,
    text: String(total),
    x: colX + (project ? 100 : 30),
    y: 200,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    roleName: "body",
    nativeAttributes: true,
  });
  return [labelSlot, totalSlot];
}

function _getActiveTallyMotions(
  input: TallyDiagnosticInput,
): BallotMotionKind[] {
  const active = TALLY_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearBallotObstacleBands(
      input.bands,
      input.poseCanvasBase,
      input.obstacles.filter((item) => {
        return !item.motions.some((motion) => {
          return motion === kind;
        });
      }),
    );
    return doesBallotMotionStrictlyTighten(withoutKind, input.allRect);
  });
  return [...new Set(["exit" as const, ...active])];
}

function _getTallyDiagnostic(
  input: TallyDiagnosticInput,
): ReturnType<typeof getBallotSlotDiagnostic> {
  const { poseCanvasBase, allRect, bands, obstacles, theme } = input;
  const boxRect = clearBallotObstacleBands(
    bands,
    poseCanvasBase,
    obstacles.filter((item) => {
      return item.kind === "box";
    }),
  );
  const shapeRect = clearBallotObstacleBands(
    bands,
    poseCanvasBase,
    obstacles.filter((item) => {
      return item.kind === "shape";
    }),
  );
  const motionKinds = _getActiveTallyMotions(input);
  return getBallotSlotDiagnostic({
    theme,
    boxNeighbor: doesBallotCategoryContribute(poseCanvasBase, allRect, boxRect)
      ? createBallotNeighbor("ballotBox.body", "sketch.box")
      : undefined,
    shapeNeighbor: doesBallotCategoryContribute(
      poseCanvasBase,
      allRect,
      shapeRect,
    )
      ? createBallotNeighbor("ballotBox.lid", "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor: createBallotNeighbor(
      "projectDisplay",
      `motion.${motionKinds[0]}.easing`,
    ),
  });
}

function _getTallyObstaclesAcrossPoses(
  columnIndex: number,
  staticTextBands: readonly StockSlotLineBox[],
  context: Readonly<BallotTallyContext>,
): BallotObstacle[] {
  const columnWidth = 864 / (context.input.projects.length + 1);
  const project =
    columnIndex < context.input.projects.length
      ? context.input.projects[columnIndex]
      : null;
  const symbolObstacles = project
    ? getProjectSymbolObstacles(
        project.symbol,
        48 + columnIndex * columnWidth + 30,
        191,
        context.metrics.emphasisHalf,
        [],
      )
    : [];
  const worldObstacles = context.timeline.flatMap((pose) => {
    return _getWorldObstaclesAtPose(pose, staticTextBands, context).map(
      (item) => {
        return shiftBallotObstacleY(item, pose.displayOffset);
      },
    );
  });
  return [...symbolObstacles, ...worldObstacles];
}

/** Declares un-cleared tally label and optional raw total slots. */
export function getBallotTallyBaseSlots(
  context: Readonly<BallotTallyContext>,
): TextSlot[] {
  const columnWidth = 864 / (context.input.projects.length + 1);
  const columns: Array<Input["projects"][number] | null> = [
    ...context.input.projects,
    null,
  ];
  return columns.flatMap((project, columnIndex) => {
    return _createTallyBaseForColumn(
      columnIndex,
      columnWidth,
      project,
      context,
    );
  });
}

/** Clears one moving tally label or total slot across all 180 display poses. */
export function clearBallotTallySlot(
  slot: Readonly<TextSlot>,
  columnIndex: number,
  staticTextBands: readonly StockSlotLineBox[],
  context: Readonly<BallotTallyContext>,
): TextSlot {
  const poseCanvasBase = _getTallyPoseCanvasBase(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    context.timeline,
  );
  if (isBlankBallotSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(
        poseCanvasBase,
        poseCanvasBase,
      ),
    };
  }
  const bands = getBallotSlotLineBands(slot);
  const obstacles = _getTallyObstaclesAcrossPoses(
    columnIndex,
    staticTextBands,
    context,
  );
  const allRect = clearBallotObstacleBands(bands, poseCanvasBase, obstacles);
  const diagnostic = _getTallyDiagnostic({
    poseCanvasBase,
    allRect,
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
