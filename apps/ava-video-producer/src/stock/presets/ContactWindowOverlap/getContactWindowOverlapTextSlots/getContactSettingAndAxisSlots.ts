import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CONTACT_OVERLAP_ITEM,
  createContactNeighbor,
  getContactSlotDiagnostic,
  type ContactFramePose,
  type ContactThemeMetrics,
} from "../ContactWindowOverlapTextGeometry";
import {
  getContactAxisLineObstacle,
  getContactBuildingObstacle,
  getContactStencilObstacles,
} from "./getContactObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContactWindowOverlap.schema";

/** Shared context for building contact window overlap text slots. */
export type ContactSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<ContactThemeMetrics>;
  timeline: readonly ContactFramePose[];
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearWrappedSlot(
  base: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
  };
}

function _buildNativeLabelRawSlot(
  theme: ResolvedVideoTheme,
  text: string,
): SingleLineTextSlot {
  const selected = theme.semantic.text.graphic.label;
  return {
    item: CONTACT_OVERLAP_ITEM,
    slotId: "records.count",
    fieldPath: ["records"],
    tokenPath: "text.graphic.label",
    text,
    role: {
      ...selected,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    fontSize: selected.fontSize,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    x: 32,
    y: 140,
    width: 240,
    anchor: "start",
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _buildVenueSlot(
  context: Readonly<ContactSlotContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme } = context;
  const base = getStockLabelSlot(
    theme,
    CONTACT_OVERLAP_ITEM,
    ["axis", "venueLabel"],
    input.axis.venueLabel,
    525,
    60,
    380,
    12,
    2,
  );
  return {
    ..._clearWrappedSlot(base, obstacles),
    ...getContactSlotDiagnostic({
      theme,
      boxNeighbor: createContactNeighbor("window.stencil", "sketch.box"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createContactNeighbor(
        "window.stencil",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildSettingSlots(
  context: Readonly<ContactSlotContext>,
  stencilObstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme, metrics } = context;
  const building = getContactBuildingObstacle(metrics);
  const sceneSlot = _clearWrappedSlot(
    getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    [building],
  );
  const denomSlot = _clearWrappedSlot(
    getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["copy", "denominator"],
      input.copy.denominator,
      32,
      70,
      300,
      12,
      3,
    ),
    [building],
  );
  return [
    sceneSlot,
    _buildVenueSlot(context, [building, ...stencilObstacles]),
    denomSlot,
    _buildNativeLabelRawSlot(theme, String(input.records.length)),
  ];
}

function _buildAxisEndSlot(
  context: Readonly<ContactSlotContext>,
  kind: "start" | "end",
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const { input, theme } = context;
  const base = getStockRawSlot(theme, {
    item: CONTACT_OVERLAP_ITEM,
    slotId: `axis.${kind}`,
    fieldPath: ["axis", kind],
    text: String(input.axis[kind]),
    x: kind === "start" ? 280 : 910,
    y: 170,
    width: 630,
    anchor: kind === "start" ? "start" : "end",
    nativeAttributes: true,
  });
  const paint = getStockTextPaint(base);
  const cleared = getBoundsClearedOfObstacles({
    bands: paint ? [paint] : [],
    initial: CANVAS_EDGES,
    obstacles,
  });
  return {
    ...base,
    width: cleared.width,
    availableBounds: cleared,
    ...getContactSlotDiagnostic({
      theme,
      boxNeighbor: createContactNeighbor("window.stencil", "sketch.box"),
      shapeNeighbor: createContactNeighbor("axis.line", "sketch.shape"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createContactNeighbor(
        "window.stencil",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildWindowSlot(
  context: Readonly<ContactSlotContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme } = context;
  const base = getStockLabelSlot(
    theme,
    CONTACT_OVERLAP_ITEM,
    ["investigationWindow", "label"],
    input.investigationWindow.label,
    350,
    125,
    530,
    12,
    2,
  );
  return {
    ..._clearWrappedSlot(base, obstacles),
    ...getContactSlotDiagnostic({
      theme,
      boxNeighbor: createContactNeighbor("window.stencil", "sketch.box"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createContactNeighbor(
        "window.stencil",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildAxisLabelSlots(
  context: Readonly<ContactSlotContext>,
  stencilObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme, metrics } = context;
  const building = getContactBuildingObstacle(metrics);
  const axisLine = getContactAxisLineObstacle();
  const unitSlot: WrappedTextSlot = {
    ..._clearWrappedSlot(
      getStockLabelSlot(
        theme,
        CONTACT_OVERLAP_ITEM,
        ["axis", "unitLabel"],
        input.axis.unitLabel,
        32,
        160,
        240,
        12,
        3,
      ),
      [axisLine],
    ),
    ...getContactSlotDiagnostic({
      theme,
      shapeNeighbor: createContactNeighbor("axis.line", "sketch.shape"),
    }),
  };
  return [
    _buildWindowSlot(context, [building, axisLine, ...stencilObstacles]),
    unitSlot,
  ];
}

/** Declares setting and axis text slots for contact window overlap. */
export function getContactSettingAndAxisSlots(
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  const stencilObstacles = getContactStencilObstacles(
    context.metrics,
    context.timeline,
  );
  const axisObstacles = [getContactAxisLineObstacle(), ...stencilObstacles];
  return [
    ..._buildSettingSlots(context, stencilObstacles),
    ..._buildAxisLabelSlots(context, stencilObstacles),
    _buildAxisEndSlot(context, "start", axisObstacles),
    _buildAxisEndSlot(context, "end", axisObstacles),
  ];
}
