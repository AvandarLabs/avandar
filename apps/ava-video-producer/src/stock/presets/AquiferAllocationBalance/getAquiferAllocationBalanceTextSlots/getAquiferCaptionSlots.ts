import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  AQUIFER_ITEM,
  createAquiferNeighbor,
  getAquiferSlotDiagnostic,
} from "../AquiferAllocationBalanceTextGeometry";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferBuildContext } from "./getAquiferBudgetSlots";

type CaptionSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  hasShapeNeighbor: boolean;
  hasMotionNeighbor: boolean;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _createCaptionSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
  hasDynamicNeighbor: boolean,
): CaptionSpec {
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    maxLines,
    hasShapeNeighbor: hasDynamicNeighbor,
    hasMotionNeighbor: hasDynamicNeighbor,
  };
}

function _getBoundaryCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  const scopeBlank = input.boundary.scopeLabel.trim().length === 0;
  const actorBlank = input.decision.actorLabel.trim().length === 0;
  const actionBlank = input.decision.actionLabel.trim().length === 0;
  return [
    _createCaptionSpec(
      ["boundary", "label"],
      input.boundary.label,
      32,
      28,
      420,
      3,
      scopeBlank && actorBlank,
    ),
    _createCaptionSpec(
      ["boundary", "periodLabel"],
      input.boundary.periodLabel,
      500,
      28,
      428,
      3,
      scopeBlank && actionBlank,
    ),
    _createCaptionSpec(
      ["boundary", "scopeLabel"],
      input.boundary.scopeLabel,
      32,
      91,
      896,
      1,
      actorBlank || actionBlank,
    ),
  ];
}

function _getLowerCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  return [
    _createCaptionSpec(
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      32,
      128,
      420,
      3,
      true,
    ),
    _createCaptionSpec(
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      500,
      128,
      428,
      3,
      true,
    ),
    _createCaptionSpec(
      ["copy", "unit"],
      input.copy.unit,
      740,
      410,
      188,
      1,
      true,
    ),
    {
      fieldPath: ["copy", "disclaimer"],
      text: input.copy.disclaimer,
      x: 32,
      y: 589,
      width: 896,
      maxLines: 1,
      hasShapeNeighbor: input.showUnallocatedRequest,
      hasMotionNeighbor: false,
    },
  ];
}

/** Declares boundary, decision, unit, and disclaimer slots for Aquifer. */
export function getAquiferCaptionSlots(
  context: Readonly<AquiferBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const specs = [
    ..._getBoundaryCaptionSpecs(input),
    ..._getLowerCaptionSpecs(input),
  ];
  return specs.map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      AQUIFER_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      spec.maxLines,
    );
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getAquiferSlotDiagnostic({
        theme,
        shapeNeighbor: spec.hasShapeNeighbor
          ? createAquiferNeighbor("aquifer.cutaway", "sketch.shape")
          : undefined,
        motionNeighbor: spec.hasMotionNeighbor
          ? createAquiferNeighbor("planner.reach", "motion.travel.easing")
          : undefined,
      }),
    };
  });
}
