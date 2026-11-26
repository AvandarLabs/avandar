import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SATCHEL_ITEM,
  createSatchelNeighbor,
  getSatchelSlotDiagnostic,
  type SatchelFramePose,
  type SatchelOrderedExpense,
  type SatchelThemeMetrics,
} from "../SchoolCostSatchelTextGeometry";
import { getSatchelObstaclesAtPose } from "./getSatchelObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolCostSatchel.schema";

/** Shared context for School Cost Satchel slot builders. */
export type SatchelBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  ordered: readonly SatchelOrderedExpense[];
  timeline: readonly SatchelFramePose[];
  metrics: SatchelThemeMetrics;
  total: number;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _intersectOverPoses(
  context: Readonly<SatchelBuildContext>,
  baseSlot: WrappedTextSlot,
  activePoses: readonly SatchelFramePose[],
): StockTextRectangle {
  const bands = getStockSlotLineBounds(baseSlot);
  return activePoses.reduce<StockTextRectangle>((current, pose) => {
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles: getSatchelObstaclesAtPose(
        context.input,
        pose,
        context.metrics,
      ),
    });
    return getIntersectedStockBounds(current, cleared);
  }, STOCK_TEXT_CANVAS);
}

function _buildExpenseShareSlot(
  context: Readonly<SatchelBuildContext>,
  item: Readonly<SatchelOrderedExpense>,
  activePoses: readonly SatchelFramePose[],
): WrappedTextSlot {
  const shareBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SATCHEL_ITEM,
      ["expenses", item.originalIndex, "amount"],
      `${item.expense.amount} / ${context.total}`,
      item.targetX,
      479,
      96,
      12,
      1,
    ),
    slotId: `expenses.${item.originalIndex}.share`,
    anchor: "middle",
  };
  return {
    ...shareBase,
    availableBounds: _intersectOverPoses(context, shareBase, activePoses),
    ...getSatchelSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createSatchelNeighbor(
        "satchel.totalBracket",
        "sketch.shape",
      ),
      motionNeighbor: createSatchelNeighbor(
        "satchel.shareReveal",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

function _buildExpenseTravelDiagnostic(
  context: Readonly<SatchelBuildContext>,
): ReturnType<typeof getSatchelSlotDiagnostic> {
  return getSatchelSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: createSatchelNeighbor("satchel.worksurface", "sketch.shape"),
    motionNeighbor: createSatchelNeighbor(
      "satchel.expenseTravel",
      "motion.travel.easing",
    ),
    motionKinds: ["travel"],
  });
}

function _buildExpenseLabelSlot(
  context: Readonly<SatchelBuildContext>,
  item: Readonly<SatchelOrderedExpense>,
  activePoses: readonly SatchelFramePose[],
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SATCHEL_ITEM,
      ["expenses", item.originalIndex, "label"],
      item.expense.label,
      item.targetX,
      330,
      100,
      14,
      5,
    ),
    anchor: "middle",
  };
  return {
    ...base,
    availableBounds: _intersectOverPoses(context, base, activePoses),
    ..._buildExpenseTravelDiagnostic(context),
  };
}

function _buildExpenseAmountSlot(
  context: Readonly<SatchelBuildContext>,
  item: Readonly<SatchelOrderedExpense>,
  activePoses: readonly SatchelFramePose[],
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SATCHEL_ITEM,
      ["expenses", item.originalIndex, "amount"],
      String(item.expense.amount),
      item.targetX,
      435,
      90,
      20,
      1,
    ),
    anchor: "middle",
  };
  return {
    ...base,
    availableBounds: _intersectOverPoses(context, base, activePoses),
    ..._buildExpenseTravelDiagnostic(context),
  };
}

function _buildExpenseSlotsForItem(
  context: Readonly<SatchelBuildContext>,
  item: Readonly<SatchelOrderedExpense>,
): WrappedTextSlot[] {
  const activePoses = context.timeline.filter((pose) => {
    return pose.expenses[item.orderedIndex]?.amountsMounted === true;
  });
  if (activePoses.length === 0) {
    return [];
  }
  const primarySlots = [
    _buildExpenseLabelSlot(context, item, activePoses),
    _buildExpenseAmountSlot(context, item, activePoses),
  ];
  if (!context.input.showExpenseShares) {
    return primarySlots;
  }
  return [...primarySlots, _buildExpenseShareSlot(context, item, activePoses)];
}

/** Declares mounted label, amount, and optional share slots per expense. */
export function getSatchelExpenseSlots(
  context: Readonly<SatchelBuildContext>,
): WrappedTextSlot[] {
  return context.ordered.flatMap((item) => {
    return _buildExpenseSlotsForItem(context, item);
  });
}
