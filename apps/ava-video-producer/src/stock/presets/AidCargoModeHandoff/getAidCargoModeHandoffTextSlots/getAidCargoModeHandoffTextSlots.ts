import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  AID_CARGO_ITEM,
  createAidCargoNeighbor,
  getAidCargoSlotDiagnostic,
  getAidCargoThemeMetrics,
  getAidCargoTimelineFromTheme,
} from "../AidCargoModeHandoffTextGeometry";
import { getAidCargoClearanceRelations } from "./getAidCargoClearanceRelations";
import { getAidCargoObstaclesForPose } from "./getAidCargoObstaclesForPose";
import {
  getAidCargoOrdinalSlots,
  type AidCargoBuildContext,
} from "./getAidCargoOrdinalSlots";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AidCargoModeHandoff.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _areCarriersAboveSpanBlank(
  input: Readonly<Input>,
  left: number,
  right: number,
): boolean {
  const overlapping = input.carriers.filter((_carrier, index) => {
    const carrierX = 60 + (index * 620) / (input.carriers.length - 1);
    return carrierX < right && left < carrierX + 250;
  });
  return overlapping.every((carrier) => {
    return carrier.handoffLabel.trim().length === 0;
  });
}

function _toNativeRole(role: Readonly<ResolvedTypeStyle>): ResolvedTypeStyle {
  return {
    ...role,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _finalizeWrappedStaticSlot(
  theme: ResolvedVideoTheme,
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  includeBoxNeighbor: boolean,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getAidCargoSlotDiagnostic({
      theme,
      boxNeighbor: includeBoxNeighbor
        ? createAidCargoNeighbor("parcels.body", "sketch.box")
        : undefined,
      shapeNeighbor: createAidCargoNeighbor("handoff.track", "sketch.shape"),
      motionNeighbor: createAidCargoNeighbor(
        "handoff.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getCarrierHandoffSlots(
  context: Readonly<AidCargoBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  return input.carriers.map((carrier, index) => {
    const base = getStockLabelSlot(
      theme,
      AID_CARGO_ITEM,
      ["carriers", index, "handoffLabel"],
      carrier.handoffLabel,
      60 + (index * 620) / (input.carriers.length - 1),
      410,
      250,
      14,
      3,
    );
    return _finalizeWrappedStaticSlot(theme, base, obstacles, false);
  });
}

function _getHeaderAndCarrierSlots(
  context: Readonly<AidCargoBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const scenarioBase = getStockLabelSlot(
    theme,
    AID_CARGO_ITEM,
    ["scenarioCaption"],
    input.scenarioCaption,
    40,
    38,
    880,
    16,
    2,
  );
  const receivingBase = getStockLabelSlot(
    theme,
    AID_CARGO_ITEM,
    ["receivingLabel"],
    input.receivingLabel,
    625,
    100,
    280,
    14,
    3,
  );
  return [
    _finalizeWrappedStaticSlot(theme, scenarioBase, obstacles, true),
    _finalizeWrappedStaticSlot(theme, receivingBase, obstacles, true),
    ..._getCarrierHandoffSlots(context, obstacles),
  ];
}

function _getExposedLegendDiagnostic(
  theme: ResolvedVideoTheme,
  exposed: boolean,
): ReturnType<typeof getAidCargoSlotDiagnostic> {
  return exposed
    ? getAidCargoSlotDiagnostic({
        theme,
        shapeNeighbor: createAidCargoNeighbor("handoff.track", "sketch.shape"),
        motionNeighbor: createAidCargoNeighbor(
          "handoff.travel",
          "motion.travel.easing",
        ),
      })
    : undefined;
}

function _buildParcelLegendOrdinalSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const secondaryRole = _toNativeRole(theme.semantic.text.graphic.secondary);
  const left = 40 + index * 230;
  const exposed = _areCarriersAboveSpanBlank(input, left, left + 25);
  const ordinalBase: SingleLineTextSlot = {
    item: AID_CARGO_ITEM,
    slotId: `parcels.${index}.legendOrdinal`,
    fieldPath: ["parcels", index],
    tokenPath: "text.graphic.secondary",
    text: String(index + 1),
    role: secondaryRole,
    fontSize: secondaryRole.fontSize,
    x: left,
    y: 505,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
  const paint = getStockTextPaint(ordinalBase);
  const bands = paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
  return {
    ...ordinalBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ..._getExposedLegendDiagnostic(theme, exposed),
  };
}

function _getParcelLegendSlots(
  context: Readonly<AidCargoBuildContext>,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme } = context;
  if (!input.showParcelLabels) {
    return [];
  }
  return input.parcels.flatMap((parcel, index) => {
    const labelLeft = 65 + index * 230;
    const exposed = _areCarriersAboveSpanBlank(
      input,
      labelLeft,
      labelLeft + 195,
    );
    const labelBase = getStockLabelSlot(
      theme,
      AID_CARGO_ITEM,
      ["parcels", index, "label"],
      parcel.label,
      labelLeft,
      505,
      195,
      14,
      4,
    );
    return [
      _buildParcelLegendOrdinalSlot(input, theme, index, obstacles),
      {
        ...labelBase,
        availableBounds: getBoundsClearedOfObstacles({
          bands: getStockSlotLineBounds(labelBase),
          initial: CANVAS_EDGES,
          obstacles,
        }),
        ..._getExposedLegendDiagnostic(theme, exposed),
      },
    ];
  });
}

/**
 * Declares every checked wrapped and raw text slot for
 * `aid-cargo-mode-handoff`, including moving parcel ordinals and optional
 * parcel legend entries.
 */
export function getAidCargoModeHandoffTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: AidCargoBuildContext = {
    input,
    theme,
    timeline: getAidCargoTimelineFromTheme(input, theme),
    metrics: getAidCargoThemeMetrics(theme),
  };
  const obstacles = context.timeline.flatMap((pose) => {
    return getAidCargoObstaclesForPose(input, pose, context.metrics);
  });
  const staticSlots = [
    ..._getHeaderAndCarrierSlots(context, obstacles),
    ..._getParcelLegendSlots(context, obstacles),
  ];
  const clearedStatic = withStockTextClearance(
    staticSlots,
    getAidCargoClearanceRelations(input),
  ).map(_clampClearedSlot);
  return [...clearedStatic, ...getAidCargoOrdinalSlots(context)];
}
