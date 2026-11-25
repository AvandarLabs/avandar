import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  DASHBOARD_ASSEMBLY_ITEM,
  type DashboardFramePose,
  type DashboardRect,
  type DashboardThemeMetrics,
} from "../DashboardSlotAssemblyTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../DashboardSlotAssembly.schema";

/** Shared build state for Dashboard Slot Assembly slot producers. */
export type DashboardBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly DashboardFramePose[];
  metrics: Readonly<DashboardThemeMetrics>;
  paintOrderRanks: readonly number[];
  boardTitleSlot: WrappedTextSlot;
  boardTitleLines: readonly StockSlotLineBox[];
};

/** Precomputed slot metadata for one widget panel's title or body line. */
export type DashboardWidgetSlotEntry = {
  slot: WrappedTextSlot;
  lineBounds: readonly StockSlotLineBox[];
  offsetX: number;
  offsetY: number;
};

/** Grouped precomputed entries and settled rectangle for one widget panel. */
export type DashboardWidgetEntryGroup = {
  widgetIndex: number;
  featured: boolean;
  compact: boolean;
  bodyLines: number;
  settledRect: DashboardRect;
  entries: readonly DashboardWidgetSlotEntry[];
};

function _getMinimumPanelWidth(
  timeline: readonly DashboardFramePose[],
  widgetIndex: number,
): number {
  return Math.min(
    ...timeline.map((pose) => {
      return pose.widgetRects[widgetIndex].width;
    }),
  );
}

function _buildLineEntry(
  context: Readonly<DashboardBuildContext>,
  widgetIndex: number,
  settledRect: Readonly<DashboardRect>,
  minWidth: number,
  compact: boolean,
  lineIndex: number,
): DashboardWidgetSlotEntry {
  const widget = context.input.widgets[widgetIndex];
  const bodyLines = compact ? 2 : 3;
  const offsetX = widget.kind === "list" ? 22 : 12;
  const offsetY = (compact ? 56 : 84) + lineIndex * bodyLines * 15.6;
  const slot = getStockLabelSlot(
    context.theme,
    DASHBOARD_ASSEMBLY_ITEM,
    ["widgets", widgetIndex, "lines", lineIndex],
    widget.lines[lineIndex],
    settledRect.x + offsetX,
    settledRect.y + offsetY,
    minWidth - (widget.kind === "list" ? 34 : 24),
    widget.kind === "value" ? 16 : 12,
    widget.kind === "value" ? 4 : bodyLines,
  );
  return {
    slot,
    lineBounds: getStockSlotLineBounds(slot),
    offsetX,
    offsetY,
  };
}

/** Returns the outer stroked obstacle box for one widget panel at one pose. */
export function getDashboardPanelOuterBox(
  rect: Readonly<DashboardRect>,
  halfStroke: number,
): StockObstacleBox {
  return {
    xMin: rect.x - halfStroke,
    xMax: rect.x + rect.width + halfStroke,
    yMin: rect.y - halfStroke,
    yMax: rect.y + rect.height + halfStroke,
  };
}

function _buildTitleEntry(
  context: Readonly<DashboardBuildContext>,
  widgetIndex: number,
  settledRect: Readonly<DashboardRect>,
  minWidth: number,
  compact: boolean,
): DashboardWidgetSlotEntry {
  const slot = getStockLabelSlot(
    context.theme,
    DASHBOARD_ASSEMBLY_ITEM,
    ["widgets", widgetIndex, "title"],
    context.input.widgets[widgetIndex].title,
    settledRect.x + 12,
    settledRect.y + 22,
    minWidth - 24,
    14,
    compact ? 2 : 3,
  );
  return {
    slot,
    lineBounds: getStockSlotLineBounds(slot),
    offsetX: 12,
    offsetY: 22,
  };
}

/** Builds settled-anchor, minimum-width widget entries for all widgets. */
export function getDashboardWidgetEntryGroups(
  context: Readonly<DashboardBuildContext>,
): DashboardWidgetEntryGroup[] {
  const { input, timeline } = context;
  const settledPose = timeline[timeline.length - 1];
  return input.widgets.map((widget, widgetIndex) => {
    const featured = widget.id === input.featuredWidgetId;
    const compact = input.layout === "feature-left" ? !featured : featured;
    const bodyLines = compact ? 2 : 3;
    const settledRect = settledPose.widgetRects[widgetIndex];
    const minWidth = _getMinimumPanelWidth(timeline, widgetIndex);
    const titleEntry = _buildTitleEntry(
      context,
      widgetIndex,
      settledRect,
      minWidth,
      compact,
    );
    const lineEntries = widget.lines.map((_line, lineIndex) => {
      return _buildLineEntry(
        context,
        widgetIndex,
        settledRect,
        minWidth,
        compact,
        lineIndex,
      );
    });
    return {
      widgetIndex,
      featured,
      compact,
      bodyLines,
      settledRect,
      entries: [titleEntry, ...lineEntries],
    };
  });
}
