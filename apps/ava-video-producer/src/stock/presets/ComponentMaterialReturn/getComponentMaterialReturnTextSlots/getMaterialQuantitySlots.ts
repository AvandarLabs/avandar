import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createMaterialNeighbor,
  getMaterialSlotDiagnostic,
  MATERIAL_RETURN_ITEM,
} from "../ComponentMaterialReturnTextGeometry";
import { getMaterialBalanceFromInput } from "../getMaterialBalanceFromInput";
import {
  getMaterialOperatorObstacles,
  getMaterialOutputShellBorders,
  getMaterialPartBox,
  getMaterialShellAndBinObstacles,
} from "./getMaterialObstacles";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { MaterialSlotContext } from "./getMaterialPartSlots";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

type QuantitySpec = Readonly<{
  key: "returned" | "replacement" | "assembled" | "recycle" | "residue";
  value: number;
  x: number;
  y: number;
  width: number;
}>;

function _buildQuantitySlot(
  context: Readonly<MaterialSlotContext>,
  spec: QuantitySpec,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme, assembled } = context;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["copy", "unit"],
      `${spec.value} ${input.copy.unit}`,
      spec.x,
      spec.y,
      spec.width,
      12,
      3,
    ),
    slotId: `quantities.${spec.key}`,
  };
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getMaterialSlotDiagnostic({
      theme,
      boxNeighbor:
        spec.key === "assembled" && assembled > 0
          ? createMaterialNeighbor("output.shell", "sketch.box")
          : undefined,
      shapeNeighbor: createMaterialNeighbor("returned.shell", "sketch.shape"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createMaterialNeighbor(
        `quantities.${spec.key}`,
        "motion.reveal.easing",
      ),
    }),
  };
}

/** Builds quantity readout slots active once the 108-frame reveal starts. */
export function getMaterialQuantitySlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, metrics, timeline, assembled } = context;
  const visiblePoses = timeline.filter((pose) => {
    return pose.quantitiesVisible;
  });
  if (visiblePoses.length === 0) {
    return [];
  }
  const balance = getMaterialBalanceFromInput(input);
  const dynamicObstacles = visiblePoses.flatMap((pose) => {
    return [
      ...getMaterialShellAndBinObstacles(input, metrics, pose.lidOpen),
      ...(assembled > 0 ? getMaterialOutputShellBorders(metrics) : []),
      ...getMaterialOperatorObstacles(pose, metrics),
      ...pose.parts.map(getMaterialPartBox),
    ];
  });
  const specs: readonly QuantitySpec[] = [
    { key: "returned", value: balance.returned, x: 50, y: 350, width: 270 },
    {
      key: "replacement",
      value: balance.replacement,
      x: 50,
      y: 395,
      width: 270,
    },
    { key: "assembled", value: assembled, x: 420, y: 350, width: 280 },
    { key: "recycle", value: balance.recycle, x: 730, y: 120, width: 210 },
    { key: "residue", value: balance.residue, x: 730, y: 212, width: 210 },
  ];
  return specs.map((spec) => {
    return _buildQuantitySlot(context, spec, dynamicObstacles);
  });
}
