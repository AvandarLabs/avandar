import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BATTERY_ITEM,
  createBatteryNeighbor,
  getBatterySlotDiagnostic,
} from "../BatteryDispatchBalanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BatteryDispatchBalance.schema";

type EquationTermSpec = {
  key: string;
  label: string;
  labelPath: ReadonlyArray<string | number>;
  value: number;
  valuePath: ReadonlyArray<string | number>;
  operator: string;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getLeftEquationSpecs(input: Readonly<Input>): EquationTermSpec[] {
  const { battery, cycle, copy } = input;
  const final =
    battery.initialStoredKwh +
    cycle.chargeInputKwh -
    cycle.chargeLossKwh -
    cycle.deliveredKwh -
    cycle.dischargeLossKwh;
  return [
    {
      key: "initialStored",
      label: copy.stored,
      labelPath: ["copy", "stored"],
      value: battery.initialStoredKwh,
      valuePath: ["battery", "initialStoredKwh"],
      operator: "+",
    },
    {
      key: "chargeInput",
      label: copy.input,
      labelPath: ["copy", "input"],
      value: cycle.chargeInputKwh,
      valuePath: ["cycle", "chargeInputKwh"],
      operator: "=",
    },
    {
      key: "finalStored",
      label: copy.stored,
      labelPath: ["copy", "stored"],
      value: final,
      valuePath: ["cycle"],
      operator: "+",
    },
  ];
}

function _getRightEquationSpecs(input: Readonly<Input>): EquationTermSpec[] {
  const { cycle, copy } = input;
  return [
    {
      key: "delivered",
      label: copy.delivered,
      labelPath: ["copy", "delivered"],
      value: cycle.deliveredKwh,
      valuePath: ["cycle", "deliveredKwh"],
      operator: "+",
    },
    {
      key: "chargeLoss",
      label: copy.chargeLoss,
      labelPath: ["copy", "chargeLoss"],
      value: cycle.chargeLossKwh,
      valuePath: ["cycle", "chargeLossKwh"],
      operator: "+",
    },
    {
      key: "dischargeLoss",
      label: copy.dischargeLoss,
      labelPath: ["copy", "dischargeLoss"],
      value: cycle.dischargeLossKwh,
      valuePath: ["cycle", "dischargeLossKwh"],
      operator: "",
    },
  ];
}

function _getSingleLineBands(slot: SingleLineTextSlot): StockObstacleBox[] {
  const paint = getStockTextPaint(slot);
  return paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
}

function _getVesselMotionDiagnostic(
  theme: ResolvedVideoTheme,
): ReturnType<typeof getBatterySlotDiagnostic> {
  return getBatterySlotDiagnostic({
    theme,
    boxNeighbor: createBatteryNeighbor("battery.casing", "sketch.box"),
    shapeNeighbor: createBatteryNeighbor("battery.paths", "sketch.shape"),
    motionNeighbor: createBatteryNeighbor(
      "dispatch.travel",
      "motion.travel.easing",
    ),
  });
}

function _buildOperatorSlot(
  theme: ResolvedVideoTheme,
  term: Readonly<EquationTermSpec>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const secondary = theme.semantic.text.graphic.secondary;
  const hasEffect =
    (secondary.textShadow?.alpha ?? 0) > 0 ||
    (secondary.glow?.opacity ?? 0) > 0;
  const baseSlot: SingleLineTextSlot = {
    item: BATTERY_ITEM,
    slotId: `equation.${term.key}.operator`,
    fieldPath: term.valuePath,
    tokenPath: "text.graphic.secondary",
    text: term.operator,
    role: secondary,
    fontSize: secondary.fontSize,
    x: 164 + index * 152,
    y: 539,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "start",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
  const diagnostic =
    term.operator.length === 0
      ? undefined
      : hasEffect
        ? {
            unsupportedGeometry: "text-effect" as const,
            unsupportedGeometryField: "text.graphic.secondary",
          }
        : _getVesselMotionDiagnostic(theme);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getSingleLineBands(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...diagnostic,
  };
}

function _buildTermLabelSlot(
  theme: ResolvedVideoTheme,
  term: Readonly<EquationTermSpec>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const labelBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      BATTERY_ITEM,
      term.labelPath,
      term.label,
      32 + index * 152,
      455,
      124,
      12,
      4,
    ),
    slotId: `equation.${term.key}.label`,
  };
  return {
    ...labelBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(labelBase),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getBatterySlotDiagnostic({
      theme,
      boxNeighbor: createBatteryNeighbor("battery.casing", "sketch.box"),
      shapeNeighbor: createBatteryNeighbor("battery.paths", "sketch.shape"),
    }),
  };
}

function _buildTermValueSlot(
  theme: ResolvedVideoTheme,
  term: Readonly<EquationTermSpec>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const valueBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      BATTERY_ITEM,
      term.valuePath,
      String(term.value),
      32 + index * 152,
      530,
      124,
      12,
      3,
    ),
    slotId: `equation.${term.key}.value`,
  };
  const isExposed = term.label.trim().length === 0;
  return {
    ...valueBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(valueBase),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...(isExposed ? _getVesselMotionDiagnostic(theme) : {}),
  };
}

function _buildEquationTermSlots(
  theme: ResolvedVideoTheme,
  term: Readonly<EquationTermSpec>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  return [
    _buildTermLabelSlot(theme, term, index, obstacles),
    _buildTermValueSlot(theme, term, index, obstacles),
    _buildOperatorSlot(theme, term, index, obstacles),
  ];
}

/** Declares equation term labels, values, and secondary operator slots. */
export function getBatteryEquationSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const specs = [
    ..._getLeftEquationSpecs(input),
    ..._getRightEquationSpecs(input),
  ];
  return specs.flatMap((term, index) => {
    return _buildEquationTermSlots(theme, term, index, obstacles);
  });
}
