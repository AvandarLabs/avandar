import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createDashboardNeighbor,
  getDashboardSlotDiagnostic,
  type DashboardFramePose,
  type DashboardRect,
} from "../DashboardSlotAssemblyTextGeometry";
import {
  getDashboardPanelOuterBox,
  type DashboardBuildContext,
  type DashboardWidgetEntryGroup,
  type DashboardWidgetSlotEntry,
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

function _getCornerInset(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  entry: Readonly<DashboardWidgetSlotEntry>,
  liveRect: Readonly<DashboardRect>,
  strokeHalf: number,
  insetCache: Map<string, number>,
): number {
  if (entry.lineBounds.length === 0) {
    return 0;
  }
  const sizeKey = `${liveRect.width}:${liveRect.height}`;
  const cachedInset = insetCache.get(sizeKey);
  if (cachedInset !== undefined) {
    return cachedInset;
  }
  const computed = getRoundedRectInsetFromTextSlot({
    slot: entry.slot,
    width: liveRect.width,
    height: liveRect.height,
    radius: context.metrics.panelRadius,
    stroke: strokeHalf,
    top: group.settledRect.y,
  });
  insetCache.set(sizeKey, computed);
  return computed;
}

function _getPanelInnerBoundsForPose(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  entry: Readonly<DashboardWidgetSlotEntry>,
  liveRect: Readonly<DashboardRect>,
  insetCache: Map<string, number>,
): StockTextRectangle {
  const strokeHalf = group.featured
    ? context.metrics.featuredHalf
    : context.metrics.supportingHalf;
  const deltaX = liveRect.x - group.settledRect.x;
  const deltaY = liveRect.y - group.settledRect.y;
  const cornerInset = _getCornerInset(
    context,
    group,
    entry,
    liveRect,
    strokeHalf,
    insetCache,
  );
  const canvasBox = {
    x: -deltaX,
    y: -deltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  };
  const panelBox = {
    x: liveRect.x + strokeHalf + cornerInset - deltaX,
    y: liveRect.y + strokeHalf - deltaY,
    width: Math.max(0.01, liveRect.width - (strokeHalf + cornerInset) * 2),
    height: Math.max(0.01, liveRect.height - strokeHalf * 2),
  };
  return getIntersectedStockBounds(canvasBox, panelBox);
}

function _getBulletBoxesForPose(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  liveRect: Readonly<DashboardRect>,
): StockObstacleBox[] {
  const widget = context.input.widgets[group.widgetIndex];
  if (widget.kind !== "list") {
    return [];
  }
  const contentTop = liveRect.y + (group.compact ? 56 : 84);
  return widget.lines.map((_line, lineIndex) => {
    const lineY = contentTop + lineIndex * group.bodyLines * 15.6;
    return {
      xMin: liveRect.x + 12,
      xMax: liveRect.x + 16,
      yMin: lineY - 6,
      yMax: lineY - 2,
    };
  });
}

function _getForegroundObstaclesForPose(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  pose: Readonly<DashboardFramePose>,
): StockObstacleBox[] {
  const { input, metrics, paintOrderRanks, boardTitleLines } = context;
  const ownRank = paintOrderRanks[group.widgetIndex];
  const laterPanelBoxes = input.widgets.flatMap((widget, otherIndex) => {
    if (
      paintOrderRanks[otherIndex] <= ownRank ||
      !pose.widgetVisible[otherIndex]
    ) {
      return [];
    }
    const otherHalf =
      widget.id === input.featuredWidgetId
        ? metrics.featuredHalf
        : metrics.supportingHalf;
    return [getDashboardPanelOuterBox(pose.widgetRects[otherIndex], otherHalf)];
  });
  const scopeBox =
    input.scopeLabel && pose.scopeVisible ? [SCOPE_CHIP_BOX] : [];
  return [...laterPanelBoxes, ...scopeBox, ...boardTitleLines];
}

function _getEntryObstaclesForFrame(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  pose: Readonly<DashboardFramePose>,
): StockObstacleBox[] {
  if (!pose.widgetVisible[group.widgetIndex]) {
    return [];
  }
  const liveRect = pose.widgetRects[group.widgetIndex];
  const deltaX = liveRect.x - group.settledRect.x;
  const deltaY = liveRect.y - group.settledRect.y;
  const bullets = _getBulletBoxesForPose(context, group, liveRect);
  const foreground = _getForegroundObstaclesForPose(context, group, pose);
  return [...bullets, ...foreground].map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _getWidgetSlotDiagnostic(
  context: Readonly<DashboardBuildContext>,
): ReturnType<typeof getDashboardSlotDiagnostic> {
  return getDashboardSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createDashboardNeighbor("widget.panel", "sketch.box"),
    shapeNeighbor: context.input.showGuides
      ? createDashboardNeighbor("alignment.guide", "sketch.shape")
      : undefined,
    motionNeighbor: createDashboardNeighbor(
      "panel.travel",
      "motion.travel.easing",
    ),
  });
}

function _finalizeWidgetEntry(
  context: Readonly<DashboardBuildContext>,
  group: Readonly<DashboardWidgetEntryGroup>,
  entry: Readonly<DashboardWidgetSlotEntry>,
): WrappedTextSlot {
  const visiblePoses = context.timeline.filter((pose) => {
    return pose.widgetVisible[group.widgetIndex];
  });
  const insetCache = new Map<string, number>();
  const container = visiblePoses.reduce<StockTextRectangle>((current, pose) => {
    const poseBounds = _getPanelInnerBoundsForPose(
      context,
      group,
      entry,
      pose.widgetRects[group.widgetIndex],
      insetCache,
    );
    return getIntersectedStockBounds(current, poseBounds);
  }, STOCK_TEXT_CANVAS);
  const obstacles = visiblePoses.flatMap((pose) => {
    return _getEntryObstaclesForFrame(context, group, pose);
  });
  return {
    ...entry.slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: entry.lineBounds,
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles,
    }),
    ..._getWidgetSlotDiagnostic(context),
  };
}

/** Declares all moving widget title and body line slots. */
export function getDashboardWidgetSlots(
  context: Readonly<DashboardBuildContext>,
  groups: readonly DashboardWidgetEntryGroup[],
): WrappedTextSlot[] {
  return groups.flatMap((group) => {
    return group.entries.map((entry) => {
      return _finalizeWidgetEntry(context, group, entry);
    });
  });
}
