import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  DASHBOARD_ASSEMBLY_ITEM,
  createDashboardNeighbor,
  getDashboardSlotDiagnostic,
  type DashboardFramePose,
} from "../DashboardSlotAssemblyTextGeometry";
import {
  getDashboardPanelOuterBox,
  type DashboardBuildContext,
} from "./getDashboardWidgetSpecs";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

const SCOPE_CHIP_BOX: StockObstacleBox = {
  xMin: 24,
  xMax: 936,
  yMin: 80,
  yMax: 108,
};

function _getBoardAndGuideObstacles(
  context: Readonly<DashboardBuildContext>,
  pose: Readonly<DashboardFramePose>,
): StockObstacleBox[] {
  const { input, metrics } = context;
  const boardHalf = metrics.boardHalf;
  const boardBoxes: StockObstacleBox[] = pose.boardVisible
    ? [
        {
          xMin: 16 - boardHalf,
          xMax: 944 + boardHalf,
          yMin: 120 - boardHalf,
          yMax: 120 + boardHalf,
        },
      ]
    : [];
  const guideHalf = metrics.guideHalf;
  const guideBoxes: StockObstacleBox[] = pose.guideVisible
    ? [
        input.layout === "feature-left"
          ? {
              xMin: 426 - guideHalf,
              xMax: 426 + guideHalf,
              yMin: 132,
              yMax: 132 + 444 * pose.guideProgress,
            }
          : {
              xMin: 24,
              xMax: 24 + 912 * pose.guideProgress,
              yMin: 336 - guideHalf,
              yMax: 336 + guideHalf,
            },
      ]
    : [];
  return [...boardBoxes, ...guideBoxes];
}

function _getVisiblePanelBoxes(
  context: Readonly<DashboardBuildContext>,
  pose: Readonly<DashboardFramePose>,
): StockObstacleBox[] {
  const { input, metrics } = context;
  return input.widgets.flatMap((widget, widgetIndex) => {
    if (!pose.widgetVisible[widgetIndex]) {
      return [];
    }
    const half =
      widget.id === input.featuredWidgetId
        ? metrics.featuredHalf
        : metrics.supportingHalf;
    return [getDashboardPanelOuterBox(pose.widgetRects[widgetIndex], half)];
  });
}

function _getContextDiagnostic(
  context: Readonly<DashboardBuildContext>,
): ReturnType<typeof getDashboardSlotDiagnostic> {
  return getDashboardSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createDashboardNeighbor("board.frame", "sketch.box"),
    shapeNeighbor: context.input.showGuides
      ? createDashboardNeighbor("alignment.guide", "sketch.shape")
      : undefined,
    motionNeighbor: createDashboardNeighbor(
      "panel.travel",
      "motion.travel.easing",
    ),
  });
}

function _buildBoardTitleSlot(
  context: Readonly<DashboardBuildContext>,
): WrappedTextSlot {
  const obstacles = context.timeline.flatMap((pose) => {
    const scopeBox =
      context.input.scopeLabel && pose.scopeVisible ? [SCOPE_CHIP_BOX] : [];
    return [
      ..._getBoardAndGuideObstacles(context, pose),
      ..._getVisiblePanelBoxes(context, pose),
      ...scopeBox,
    ];
  });
  return {
    ...context.boardTitleSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: context.boardTitleLines,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ..._getContextDiagnostic(context),
  };
}

function _getScopeChipRect(
  baseSlot: WrappedTextSlot,
  chipRadius: number,
): StockTextRectangle {
  const chipInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 912,
    height: 28,
    radius: chipRadius,
    stroke: 0,
    top: 80,
  });
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: 24 + chipInset,
    y: 80,
    width: Math.max(0.01, 912 - chipInset * 2),
    height: 28,
  });
}

function _buildScopeLabelSlot(
  context: Readonly<DashboardBuildContext>,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    context.theme,
    DASHBOARD_ASSEMBLY_ITEM,
    ["scopeLabel"],
    context.input.scopeLabel,
    38,
    99,
    884,
    12,
    1,
  );
  const chipRect = _getScopeChipRect(baseSlot, context.metrics.chipRadius);
  const obstacles = context.timeline
    .filter((pose) => {
      return pose.scopeVisible;
    })
    .flatMap((pose) => {
      return [
        ..._getBoardAndGuideObstacles(context, pose),
        ..._getVisiblePanelBoxes(context, pose),
      ];
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: chipRect.x,
        top: chipRect.y,
        right: chipRect.x + chipRect.width,
        bottom: chipRect.y + chipRect.height,
      },
      obstacles,
    }),
    ..._getContextDiagnostic(context),
  };
}

/** Declares `boardTitle` and conditional `scopeLabel` slots. */
export function getDashboardContextSlots(
  context: Readonly<DashboardBuildContext>,
): WrappedTextSlot[] {
  const boardTitle = _buildBoardTitleSlot(context);
  return context.input.scopeLabel
    ? [boardTitle, _buildScopeLabelSlot(context)]
    : [boardTitle];
}
