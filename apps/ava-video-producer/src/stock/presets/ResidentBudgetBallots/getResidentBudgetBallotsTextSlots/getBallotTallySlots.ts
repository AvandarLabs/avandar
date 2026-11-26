import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockRawSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  createBallotNeighbor,
  getBallotSlotDiagnostic,
  RESIDENT_BALLOTS_ITEM,
  type BallotFramePose,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import {
  ballotRectangleToEdges,
  createBallotBaseSlot,
  getBallotBoxObstacles,
  getBallotResidentObstacles,
  getBallotSlotLineBands,
  getProjectSymbolObstacle,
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

type BallotTallyContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: BallotThemeMetrics;
  timeline: readonly BallotFramePose[];
};

function _shiftObstacleY(
  obstacle: Readonly<StockObstacleBox>,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: obstacle.xMin,
    xMax: obstacle.xMax,
    yMin: obstacle.yMin - deltaY,
    yMax: obstacle.yMax - deltaY,
  };
}

function _getWorldObstaclesAtPose(
  pose: Readonly<BallotFramePose>,
  context: Readonly<BallotTallyContext>,
): StockObstacleBox[] {
  const papers: StockObstacleBox[] = pose.papers.map((paper) => {
    return {
      xMin: paper.x - BALLOT_UNIT_HALF_STROKE,
      xMax: paper.x + paper.width + BALLOT_UNIT_HALF_STROKE,
      yMin: paper.y - BALLOT_UNIT_HALF_STROKE,
      yMax: paper.y + paper.height + BALLOT_UNIT_HALF_STROKE,
    };
  });
  return [
    ...getBallotBoxObstacles(pose, context.metrics),
    ...getBallotResidentObstacles(pose, context.metrics),
    ...papers,
  ];
}

function _getTallyBoundsAcrossPoses(
  bands: readonly StockSlotLineBox[],
  symbolBox: StockObstacleBox | undefined,
  context: Readonly<BallotTallyContext>,
): StockTextRectangle {
  return context.timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const deltaY = pose.displayOffset;
    const shiftedCanvas: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const obstacles = [
      ...(symbolBox ? [symbolBox] : []),
      ..._getWorldObstaclesAtPose(pose, context).map((box) => {
        return _shiftObstacleY(box, deltaY);
      }),
    ];
    const poseBounds = getBoundsClearedOfObstacles({
      bands,
      initial: ballotRectangleToEdges(shiftedCanvas),
      obstacles,
    });
    return getIntersectedStockBounds(bounds, poseBounds);
  }, STOCK_TEXT_CANVAS);
}

function _createTallyLabelSlot(
  columnIndex: number,
  columnWidth: number,
  project: Input["projects"][number] | null,
  context: Readonly<BallotTallyContext>,
): WrappedTextSlot {
  const colX = 48 + columnIndex * columnWidth;
  const fieldPath = project
    ? (["projects", columnIndex, "label"] as const)
    : (["labels", "abstained"] as const);
  const diagnostic = getBallotSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createBallotNeighbor("ballotBox.body", "sketch.box"),
    shapeNeighbor: createBallotNeighbor("ballotBox.lid", "sketch.shape"),
    motionKinds: ["travel", "exit"],
    motionNeighbor: createBallotNeighbor(
      "projectDisplay",
      "motion.exit.easing",
    ),
  });
  const base = createBallotBaseSlot(
    {
      fieldPath,
      text: project ? project.label : context.input.labels.abstained,
      x: colX,
      y: 224,
      width: columnWidth - 16,
      fontSize: 14,
      maxLines: 4,
    },
    context.theme,
    diagnostic,
  );
  const symbolBox = project
    ? getProjectSymbolObstacle(
        project.symbol,
        colX + 30,
        191,
        context.metrics.emphasisHalf,
      )
    : undefined;
  return {
    ...base,
    availableBounds: _getTallyBoundsAcrossPoses(
      getBallotSlotLineBands(base),
      symbolBox,
      context,
    ),
  };
}

function _createTallyTotalSlot(
  columnIndex: number,
  columnWidth: number,
  project: Input["projects"][number] | null,
  context: Readonly<BallotTallyContext>,
): SingleLineTextSlot {
  const colX = 48 + columnIndex * columnWidth;
  const total = context.input.ballots.filter((ballot) => {
    return ballot.projectId === (project?.id ?? null);
  }).length;
  const fieldPath = project
    ? (["projects", columnIndex, "total"] as const)
    : (["abstained", "total"] as const);
  const diagnostic = getBallotSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createBallotNeighbor("ballotBox.body", "sketch.box"),
    shapeNeighbor: createBallotNeighbor("ballotBox.lid", "sketch.shape"),
    motionKinds: ["travel", "exit"],
    motionNeighbor: createBallotNeighbor(
      "projectDisplay",
      "motion.exit.easing",
    ),
  });
  const base = getStockRawSlot(context.theme, {
    item: RESIDENT_BALLOTS_ITEM,
    slotId: fieldPath.join("."),
    fieldPath,
    text: String(total),
    x: colX + (project ? 100 : 30),
    y: 200,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    roleName: "body",
    nativeAttributes: true,
    ...(diagnostic ?? {}),
  });
  const paint = getStockTextPaint(base);
  const bands: StockSlotLineBox[] = paint ? [paint] : [];
  const symbolBox = project
    ? getProjectSymbolObstacle(
        project.symbol,
        colX + 30,
        191,
        context.metrics.emphasisHalf,
      )
    : undefined;
  return {
    ...base,
    availableBounds: _getTallyBoundsAcrossPoses(bands, symbolBox, context),
  };
}

/** Declares moving project/abstention labels and optional raw total slots. */
export function getBallotTallySlots(
  context: Readonly<BallotTallyContext>,
): TextSlot[] {
  const columnWidth = 864 / (context.input.projects.length + 1);
  const columns: Array<Input["projects"][number] | null> = [
    ...context.input.projects,
    null,
  ];
  return columns.flatMap((project, columnIndex) => {
    const label = _createTallyLabelSlot(
      columnIndex,
      columnWidth,
      project,
      context,
    );
    if (!context.input.showTotals) {
      return [label];
    }
    return [
      label,
      _createTallyTotalSlot(columnIndex, columnWidth, project, context),
    ];
  });
}
