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
import { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import {
  getMaterialOperatorObstacles,
  getMaterialPartBox,
  getMaterialShellAndBinObstacles,
  getMaterialSwatchObstacles,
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

function _getMotionObstacles(
  context: Readonly<MaterialSlotContext>,
): StockObstacleBox[] {
  const { input, metrics, timeline } = context;
  return [
    ...getMaterialSwatchObstacles(),
    ...timeline.flatMap((pose) => {
      return [
        ...getMaterialShellAndBinObstacles(input, metrics, pose.lidOpen),
        ...getMaterialOperatorObstacles(pose, metrics),
        ...pose.parts.map(getMaterialPartBox),
      ];
    }),
  ];
}

function _buildDecisionSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const specs = [
    {
      field: "actorLabel",
      text: input.decision.actorLabel,
      x: 45,
      width: 400,
    },
    {
      field: "actionLabel",
      text: input.decision.actionLabel,
      x: 500,
      width: 410,
    },
  ] as const;
  return specs.map(({ field, text, x, width }) => {
    const base = getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["decision", field],
      text,
      x,
      34,
      width,
      12,
      3,
    );
    return {
      ...base,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(base),
        initial: CANVAS_EDGES,
        obstacles: getMaterialSwatchObstacles(),
      }),
    };
  });
}

const CAPTION_SPECS = [
  { key: "returned", x: 50, y: 70, width: 270, nearMotion: false },
  { key: "output", x: 420, y: 70, width: 280, nearMotion: false },
  { key: "reuse", x: 45, y: 120, width: 300, nearMotion: true },
  { key: "repair", x: 380, y: 120, width: 300, nearMotion: true },
  { key: "recycle", x: 730, y: 70, width: 210, nearMotion: false },
  { key: "residue", x: 730, y: 160, width: 210, nearMotion: true },
  { key: "replacement", x: 50, y: 170, width: 300, nearMotion: true },
] as const;

function _buildCaptionSlots(
  context: Readonly<MaterialSlotContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  return CAPTION_SPECS.map(({ key, x, y, width, nearMotion }) => {
    const base = getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["copy", key],
      input.copy[key],
      x,
      y,
      width,
      12,
      3,
    );
    return {
      ...base,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(base),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getMaterialSlotDiagnostic({
        theme,
        shapeNeighbor: nearMotion
          ? createMaterialNeighbor("operator.body", "sketch.shape")
          : undefined,
        motionKinds: nearMotion ? ["travel"] : undefined,
        motionNeighbor: nearMotion
          ? createMaterialNeighbor("operator.grip", "motion.travel.easing")
          : undefined,
      }),
    };
  });
}

function _buildLegendSlots(
  context: Readonly<MaterialSlotContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  return getMaterialItemsFromInput(input).map((item, index) => {
    const fieldPath =
      index < input.parts.length
        ? (["parts", index, "label"] as const)
        : (["replacementInputs", index - input.parts.length, "label"] as const);
    const base: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        MATERIAL_RETURN_ITEM,
        fieldPath,
        `${index + 1}. ${item.label}`,
        45 + (index % 3) * 300,
        430 + Math.floor(index / 3) * 44,
        280,
        12,
        3,
      ),
      slotId: `legend.${index}`,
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
        shapeNeighbor:
          index < 3
            ? createMaterialNeighbor("bins.residue", "sketch.shape")
            : undefined,
      }),
    };
  });
}

function _buildFooterSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const { returned, replacement, recycle, residue, assembled } =
    getMaterialBalanceFromInput(input);
  const equation = input.showMassEquation
    ? [
        {
          ...getStockLabelSlot(
            theme,
            MATERIAL_RETURN_ITEM,
            ["copy", "unit"],
            `${returned} + ${replacement} = ${assembled} + ${recycle} + ${residue} ${input.copy.unit}`,
            45,
            566,
            865,
            12,
            1,
          ),
          slotId: "massEquation",
          availableBounds: STOCK_TEXT_CANVAS,
        },
      ]
    : [];
  const disclaimer: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      MATERIAL_RETURN_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      45,
      590,
      865,
      12,
      1,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [...equation, disclaimer];
}

/** Declares header, route-caption, legend, equation, and disclaimer slots. */
export function getMaterialCopyAndLegendSlots(
  context: Readonly<MaterialSlotContext>,
): WrappedTextSlot[] {
  const obstacles = _getMotionObstacles(context);
  return [
    ..._buildDecisionSlots(context),
    ..._buildCaptionSlots(context, obstacles),
    ..._buildLegendSlots(context, obstacles),
    ..._buildFooterSlots(context),
  ];
}
