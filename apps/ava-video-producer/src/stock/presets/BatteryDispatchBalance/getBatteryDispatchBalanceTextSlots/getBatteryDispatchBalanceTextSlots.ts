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
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  BATTERY_ITEM,
  createBatteryNeighbor,
  getBatterySlotDiagnostic,
  getBatteryThemeMetrics,
  getBatteryTimelineFromTheme,
} from "../BatteryDispatchBalanceTextGeometry";
import { getBatteryClearanceRelations } from "./getBatteryClearanceRelations";
import { getBatteryEquationSlots } from "./getBatteryEquationSlots";
import { getBatteryObstacleBoxes } from "./getBatteryObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BatteryDispatchBalance.schema";

type WindowLabelSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  hasMotionNeighbor: boolean;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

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

function _isBlank(text: string): boolean {
  return text.trim().length === 0;
}

function _getDecisionSpecs(
  input: Readonly<Input>,
  rightShieldBlank: boolean,
): WindowLabelSpec[] {
  return [
    {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 32,
      y: 95,
      width: 360,
      hasBoxNeighbor: _isBlank(input.windows.sourceLabel),
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 550,
      y: 95,
      width: 378,
      hasBoxNeighbor: rightShieldBlank,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
  ];
}

function _getHeaderSpecs(input: Readonly<Input>): WindowLabelSpec[] {
  const actorBlank = _isBlank(input.decision.actorLabel);
  const actionBlank = _isBlank(input.decision.actionLabel);
  const rightShieldBlank =
    _isBlank(input.copy.capacity) && _isBlank(input.windows.loadLabel);
  return [
    {
      fieldPath: ["windows", "chargeLabel"],
      text: input.windows.chargeLabel,
      x: 32,
      y: 32,
      width: 420,
      hasBoxNeighbor: actorBlank && _isBlank(input.windows.sourceLabel),
      hasShapeNeighbor: actorBlank,
      hasMotionNeighbor: actorBlank,
    },
    {
      fieldPath: ["windows", "dispatchLabel"],
      text: input.windows.dispatchLabel,
      x: 508,
      y: 32,
      width: 420,
      hasBoxNeighbor: actionBlank && rightShieldBlank,
      hasShapeNeighbor: actionBlank,
      hasMotionNeighbor: actionBlank,
    },
    ..._getDecisionSpecs(input, rightShieldBlank),
  ];
}

function _getVesselWindowSpecs(input: Readonly<Input>): WindowLabelSpec[] {
  const vertical = input.orientation === "vertical";
  return [
    {
      fieldPath: ["windows", "sourceLabel"],
      text: input.windows.sourceLabel,
      x: 32,
      y: vertical ? 172 : 193,
      width: vertical ? 260 : 250,
      hasBoxNeighbor: true,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["windows", "loadLabel"],
      text: input.windows.loadLabel,
      x: vertical ? 500 : 678,
      y: vertical ? 328 : 193,
      width: vertical ? 420 : 250,
      hasBoxNeighbor: true,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["copy", "capacity"],
      text: input.copy.capacity,
      x: vertical ? 500 : 310,
      y: vertical ? 185 : 153,
      width: vertical ? 420 : 340,
      hasBoxNeighbor: true,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["battery", "capacityKwh"],
      text: String(input.battery.capacityKwh),
      x: vertical ? 500 : 310,
      y: vertical ? 230 : 192,
      width: vertical ? 420 : 340,
      hasBoxNeighbor: true,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
  ];
}

function _getFooterSpecs(input: Readonly<Input>): WindowLabelSpec[] {
  return [
    {
      fieldPath: ["copy", "unit"],
      text: input.copy.unit,
      x: 32,
      y: 424,
      width: 240,
      hasBoxNeighbor: true,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
    {
      fieldPath: ["copy", "disclaimer"],
      text: input.copy.disclaimer,
      x: 32,
      y: 588,
      width: 896,
      hasBoxNeighbor: false,
      hasShapeNeighbor: false,
      hasMotionNeighbor: false,
    },
  ];
}

function _buildWindowSlots(
  theme: ResolvedVideoTheme,
  specs: readonly WindowLabelSpec[],
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return specs.map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      BATTERY_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      3,
    );
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getBatterySlotDiagnostic({
        theme,
        boxNeighbor: spec.hasBoxNeighbor
          ? createBatteryNeighbor("battery.casing", "sketch.box")
          : undefined,
        shapeNeighbor: spec.hasShapeNeighbor
          ? createBatteryNeighbor("battery.paths", "sketch.shape")
          : undefined,
        motionNeighbor: spec.hasMotionNeighbor
          ? createBatteryNeighbor("dispatch.travel", "motion.travel.easing")
          : undefined,
      }),
    };
  });
}

/**
 * Declares every checked window, decision, equation label, value, and operator
 * slot for `battery-dispatch-balance` in both horizontal and vertical layouts.
 */
export function getBatteryDispatchBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getBatteryTimelineFromTheme(input, theme);
  const metrics = getBatteryThemeMetrics(theme);
  const obstacles = getBatteryObstacleBoxes(input, timeline, metrics);
  const specs = [
    ..._getHeaderSpecs(input),
    ..._getVesselWindowSpecs(input),
    ..._getFooterSpecs(input),
  ];
  const slots: TextSlot[] = [
    ..._buildWindowSlots(theme, specs, obstacles),
    ...getBatteryEquationSlots(input, theme, obstacles),
  ];
  return withStockTextClearance(slots, getBatteryClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
