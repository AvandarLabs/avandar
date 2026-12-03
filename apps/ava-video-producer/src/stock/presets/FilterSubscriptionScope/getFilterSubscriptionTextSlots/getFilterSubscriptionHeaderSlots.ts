import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CONNECTOR_BAR_Y,
  CONNECTOR_SOURCE_X,
  createSubscriptionNeighbor,
  CROSS_DIAG_HALF,
  CROSS_HALF_SPAN,
  CROSS_TOP_Y,
  FILTER_SUBSCRIPTION_ITEM,
  getSubscriptionSlotDiagnostic,
  getSubscriptionViewBox,
  SOCKET_HEIGHT,
  SOCKET_SETTLED_X,
  SOCKET_START_X,
  SOCKET_WIDTH,
  SOCKET_Y,
  VIEW_CARD_Y,
} from "../FilterSubscriptionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FilterSubscriptionScope.schema";

type HeaderSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _overlapsRangeX(
  lines: ReturnType<typeof getStockSlotLineBounds>,
  xMin: number,
  xMax: number,
): boolean {
  return lines.some((line) => {
    return line.xMax > xMin && line.xMin < xMax;
  });
}

function _getHeaderBottomAboveGraphics(
  input: Readonly<Input>,
  base: WrappedTextSlot,
  includeSocket: boolean,
): { bottom: number; hitsSocket: boolean; hitsShape: boolean } {
  const lines = getStockSlotLineBounds(base);
  const hitsSocket =
    includeSocket &&
    _overlapsRangeX(
      lines,
      SOCKET_START_X - BOX_HALF_STROKE,
      SOCKET_SETTLED_X + SOCKET_WIDTH + BOX_HALF_STROKE,
    );
  const hitsCross = input.views.some((view, viewIndex) => {
    if (view.subscribed) {
      return false;
    }
    const { centerX } = getSubscriptionViewBox(input, viewIndex);
    return _overlapsRangeX(
      lines,
      centerX - CROSS_HALF_SPAN - CROSS_DIAG_HALF,
      centerX + CROSS_HALF_SPAN + CROSS_DIAG_HALF,
    );
  });
  const hitsConnector = input.views.some((_, viewIndex) => {
    const { centerX } = getSubscriptionViewBox(input, viewIndex);
    return _overlapsRangeX(
      lines,
      Math.min(CONNECTOR_SOURCE_X, centerX) - BOX_HALF_STROKE,
      Math.max(CONNECTOR_SOURCE_X, centerX) + BOX_HALF_STROKE,
    );
  });
  const bottom = Math.min(
    hitsSocket ? SOCKET_Y - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.height,
    hitsCross ? CROSS_TOP_Y - CROSS_DIAG_HALF : STOCK_TEXT_CANVAS.height,
    hitsConnector
      ? CONNECTOR_BAR_Y - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.height,
    VIEW_CARD_Y - BOX_HALF_STROKE,
  );
  return { bottom, hitsSocket, hitsShape: hitsCross || hitsConnector };
}

type CopySlotConfig = {
  field: "context" | "source" | "result";
  x: number;
  y: number;
  width: number;
  fontSize: 14 | 12;
  maxLines: number;
};

function _buildCopySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  config: Readonly<CopySlotConfig>,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    FILTER_SUBSCRIPTION_ITEM,
    ["copy", config.field],
    input.copy[config.field],
    config.x,
    config.y,
    config.width,
    config.fontSize,
    config.maxLines,
  );
  const { bottom, hitsSocket, hitsShape } = _getHeaderBottomAboveGraphics(
    input,
    base,
    true,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getSubscriptionSlotDiagnostic({
      theme,
      boxNeighbor: hitsSocket
        ? createSubscriptionNeighbor("filter.socket", "sketch.box")
        : createSubscriptionNeighbor("views.0.card", "sketch.box"),
      shapeNeighbor: hitsShape
        ? createSubscriptionNeighbor("views.connector", "sketch.shape")
        : undefined,
      includeTravel: hitsSocket,
    }),
  };
}

function _buildMetricValueLabelSlot({
  input,
  theme,
}: Readonly<HeaderSlotsOptions>): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    FILTER_SUBSCRIPTION_ITEM,
    ["metric", "valueLabel"],
    input.metric.valueLabel,
    636,
    112,
    276,
    12,
    3,
  );
  const { bottom, hitsShape } = _getHeaderBottomAboveGraphics(
    input,
    base,
    false,
  );
  const left = SOCKET_SETTLED_X + SOCKET_WIDTH + BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: left,
      y: STOCK_TEXT_CANVAS.y,
      width: Math.max(0.01, STOCK_TEXT_CANVAS.width - left),
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getSubscriptionSlotDiagnostic({
      theme,
      boxNeighbor: createSubscriptionNeighbor("filter.socket", "sketch.box"),
      shapeNeighbor: hitsShape
        ? createSubscriptionNeighbor("views.connector", "sketch.shape")
        : undefined,
      includeTravel: true,
    }),
  };
}

function _getSocketBounds(
  slot: SingleLineTextSlot,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const radius = theme.semantic.corner.cell * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SOCKET_WIDTH,
    height: SOCKET_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: SOCKET_Y,
  });
  const left = SOCKET_SETTLED_X + BOX_HALF_STROKE + inset;
  const right = SOCKET_SETTLED_X + SOCKET_WIDTH - BOX_HALF_STROKE - inset;
  const top = SOCKET_Y + BOX_HALF_STROKE;
  const bottom = SOCKET_Y + SOCKET_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildSelectedCategorySlot({
  input,
  theme,
}: Readonly<HeaderSlotsOptions>): SingleLineTextSlot {
  const base = getLiteralDataTextSlot({
    theme,
    item: FILTER_SUBSCRIPTION_ITEM,
    slotId: "selectedCategory",
    fieldPath: ["selectedCategory"],
    text: input.selectedCategory,
    x: SOCKET_SETTLED_X + 16,
    y: 124,
    width: SOCKET_WIDTH - 16,
  });
  return {
    ...base,
    availableBounds: _getSocketBounds(base, theme),
    ...getSubscriptionSlotDiagnostic({
      theme,
      boxNeighbor: createSubscriptionNeighbor("filter.socket", "sketch.box"),
      includeTravel: true,
    }),
  };
}

/**
 * Declares `copy.context`, `copy.source`, `copy.result`, `metric.valueLabel`,
 * and `selectedCategory` for `getFilterSubscriptionTextSlots`.
 */
export function getFilterSubscriptionHeaderSlots(
  options: Readonly<HeaderSlotsOptions>,
): TextSlot[] {
  const { input, theme } = options;
  return [
    _buildCopySlot(input, theme, {
      field: "context",
      x: 48,
      y: 28,
      width: 864,
      fontSize: 14,
      maxLines: 1,
    }),
    _buildCopySlot(input, theme, {
      field: "source",
      x: 48,
      y: 53,
      width: 404,
      fontSize: 12,
      maxLines: 3,
    }),
    _buildCopySlot(input, theme, {
      field: "result",
      x: 516,
      y: 53,
      width: 396,
      fontSize: 12,
      maxLines: 3,
    }),
    _buildMetricValueLabelSlot(options),
    _buildSelectedCategorySlot(options),
  ];
}
