import { propEq } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  PLANNER_CALENDAR_ITEM,
  createPlannerNeighbor,
  getPlannerCellBox,
  getPlannerSlotDiagnostic,
  type PlannerCellBox,
  type PlannerFramePose,
  type PlannerThemeMetrics,
} from "../PersonLedSupportCalendarTextGeometry";
import {
  PLANNER_CANVAS_EDGES,
  buildPlannerStaticClearedSlot,
  getPlannerPanelInnerEdges,
  type PlannerBuildContext,
} from "./getPlannerGridSlots";
import { getPlannerObstacleBoxes } from "./getPlannerObstacleBoxes";
import { getClippedSegmentBoxesForBands } from "./getPlannerSegmentObstacles";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type SupportPoseBoundsOptions = {
  context: Readonly<PlannerBuildContext>;
  bands: readonly StockSlotLineBox[];
  agreed: Readonly<PlannerCellBox>;
  baseRect: Readonly<StockTextRectangle>;
  pose: Readonly<PlannerFramePose>;
};

function _shiftObstacleBox(
  box: Readonly<StockObstacleBox>,
  deltaX: number,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: box.xMin - deltaX,
    xMax: box.xMax - deltaX,
    yMin: box.yMin - deltaY,
    yMax: box.yMax - deltaY,
  };
}

function _getCardInnerRect(
  slot: WrappedTextSlot,
  card: Readonly<PlannerCellBox>,
  metrics: Readonly<PlannerThemeMetrics>,
): StockTextRectangle {
  const half = metrics.defaultHalf;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: card.width,
    height: card.height,
    radius: metrics.bookingRadius,
    stroke: half,
    top: card.y,
  });
  const cardRect: StockTextRectangle = {
    x: card.x + half + inset,
    y: card.y + half,
    width: card.width - (half + inset) * 2,
    height: card.height - half * 2,
  };
  const panelEdges = getPlannerPanelInnerEdges(slot, metrics);
  const panelRect: StockTextRectangle = {
    x: panelEdges.left,
    y: panelEdges.top,
    width: panelEdges.right - panelEdges.left,
    height: panelEdges.bottom - panelEdges.top,
  };
  return getIntersectedStockBounds(cardRect, panelRect);
}

function _buildExistingSlot(
  context: Readonly<PlannerBuildContext>,
  index: number,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const commitment = input.commitments[index];
  const cell = getPlannerCellBox({ input, commitment, agreed: false });
  const baseSlot = getStockLabelSlot(
    theme,
    PLANNER_CALENDAR_ITEM,
    ["commitments", index, "label"],
    commitment.label,
    cell.x + 4,
    cell.y + 20,
    cell.width - 8,
    12,
    4,
  );
  const inner = _getCardInnerRect(baseSlot, cell, metrics);
  return buildPlannerStaticClearedSlot({
    baseSlot,
    initial: {
      left: inner.x,
      top: inner.y,
      right: inner.x + inner.width,
      bottom: inner.y + inner.height,
    },
    poses: timeline,
    getObstacles: (pose) => {
      return getPlannerObstacleBoxes({
        input,
        pose,
        metrics,
        panelMode: "borders",
        includeGridCells: true,
        excludeExistingIndex: index,
        includeSupportCard: true,
      });
    },
    theme,
  });
}

function _getExistingCommitmentSlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  return context.input.commitments.flatMap((commitment, index) => {
    return commitment.kind === "existing"
      ? [_buildExistingSlot(context, index)]
      : [];
  });
}

function _getSupportPoseBounds(
  options: Readonly<SupportPoseBoundsOptions>,
): StockTextRectangle {
  const { context, bands, agreed, baseRect, pose } = options;
  const deltaX = pose.supportX - agreed.x;
  const deltaY = pose.supportY - agreed.y;
  const collected = getPlannerObstacleBoxes({
    input: context.input,
    pose,
    metrics: context.metrics,
    panelMode: "none",
    includeGridCells: false,
    includeExistingCards: false,
    includeSupportCard: false,
  });
  const shiftedSegments = collected.segments.map((segment) => {
    return {
      start: { x: segment.start.x - deltaX, y: segment.start.y - deltaY },
      end: { x: segment.end.x - deltaX, y: segment.end.y - deltaY },
      halfStroke: segment.halfStroke,
    };
  });
  return getBoundsClearedOfObstacles({
    bands,
    initial: {
      left: Math.max(baseRect.x, STOCK_TEXT_CANVAS.x - deltaX),
      top: Math.max(baseRect.y, STOCK_TEXT_CANVAS.y - deltaY),
      right: Math.min(
        baseRect.x + baseRect.width,
        STOCK_TEXT_CANVAS.width - deltaX,
      ),
      bottom: Math.min(
        baseRect.y + baseRect.height,
        STOCK_TEXT_CANVAS.height - deltaY,
      ),
    },
    obstacles: [
      ...collected.boxes.map((box) => {
        return _shiftObstacleBox(box, deltaX, deltaY);
      }),
      ...getClippedSegmentBoxesForBands(shiftedSegments, bands),
    ],
  });
}

function _getSupportProposalSlot(
  context: Readonly<PlannerBuildContext>,
  supportIndex: number,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const support = input.commitments[supportIndex];
  const proposalBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      PLANNER_CALENDAR_ITEM,
      ["commitments", supportIndex, "label"],
      support.label,
      240,
      465,
      540,
      12,
      1,
    ),
    slotId: `commitments.${supportIndex}.proposalLabel`,
  };
  return buildPlannerStaticClearedSlot({
    baseSlot: proposalBase,
    initial: PLANNER_CANVAS_EDGES,
    poses: timeline.filter((pose) => {
      return pose.isProposal;
    }),
    getObstacles: (pose) => {
      return getPlannerObstacleBoxes({
        input,
        pose,
        metrics,
        panelMode: "borders",
        includeGridCells: true,
        includeSupportCard: true,
      });
    },
    theme,
  });
}

function _getSupportAgreedBounds(
  context: Readonly<PlannerBuildContext>,
  baseSlot: WrappedTextSlot,
  agreed: Readonly<PlannerCellBox>,
): StockTextRectangle {
  const bands = getStockSlotLineBounds(baseSlot);
  const baseRect = _getCardInnerRect(baseSlot, agreed, context.metrics);
  return context.timeline
    .filter((pose) => {
      return !pose.isProposal;
    })
    .reduce<StockTextRectangle>((current, pose) => {
      return getIntersectedStockBounds(
        current,
        _getSupportPoseBounds({ context, bands, agreed, baseRect, pose }),
      );
    }, baseRect);
}

function _getSupportAgreedSlot(
  context: Readonly<PlannerBuildContext>,
  supportIndex: number,
): WrappedTextSlot {
  const { input, theme } = context;
  const support = input.commitments[supportIndex];
  const agreed = getPlannerCellBox({
    input,
    commitment: support,
    agreed: true,
  });
  const baseSlot = getStockLabelSlot(
    theme,
    PLANNER_CALENDAR_ITEM,
    ["commitments", supportIndex, "label"],
    support.label,
    agreed.x + 4,
    agreed.y + 20,
    agreed.width - 8,
    12,
    4,
  );
  return {
    ...baseSlot,
    availableBounds: _getSupportAgreedBounds(context, baseSlot, agreed),
    ...getPlannerSlotDiagnostic({
      theme,
      boxNeighbor: createPlannerNeighbor("planner.grid", "sketch.box"),
      shapeNeighbor: createPlannerNeighbor("planner.arms", "sketch.shape"),
      motionNeighbor: createPlannerNeighbor(
        "planner.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Builds checked existing, proposal, and agreed commitment text slots. */
export function getPlannerCommitmentSlots(
  context: Readonly<PlannerBuildContext>,
): WrappedTextSlot[] {
  const supportIndex = context.input.commitments.findIndex(
    propEq("kind", "support"),
  );
  return [
    ..._getExistingCommitmentSlots(context),
    ...(supportIndex >= 0
      ? [
          _getSupportProposalSlot(context, supportIndex),
          _getSupportAgreedSlot(context, supportIndex),
        ]
      : []),
  ];
}
