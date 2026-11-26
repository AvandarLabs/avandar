import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import {
  SHELTER_CAPACITY_ITEM,
  createShelterNeighbor,
  getShelterSlotDiagnostic,
} from "../ShelterUsableAreaCapacityTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

type HeaderLegendOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  obstacles: readonly StockObstacleBox[];
};

type SlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  diagnostic?: ReturnType<typeof getShelterSlotDiagnostic>;
}>;

const ROLES = ["sleeping", "circulation", "storage", "closed"] as const;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: SlotSpec,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    SHELTER_CAPACITY_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...spec.diagnostic,
  };
}

function _getRoleLegendSpecs(
  input: Readonly<Input>,
  roleAreas: Readonly<Record<string, number>>,
): SlotSpec[] {
  return ROLES.flatMap((role, index): SlotSpec[] => {
    const y = 80 + index * 60;
    return [
      {
        path: ["roleLegend", role, "index"],
        text: String(index + 1),
        x: 480,
        y,
        width: 24,
        size: 12,
        maxLines: 1,
      },
      {
        path: ["copy", role],
        text: input.copy[role],
        x: 515,
        y,
        width: 310,
        size: 12,
        maxLines: 4,
      },
      {
        path: ["roleLegend", role, "area"],
        text: String(roleAreas[role]),
        x: 850,
        y,
        width: 70,
        size: 14,
        maxLines: 1,
      },
    ];
  });
}

function _getGrossDiag(theme: ResolvedVideoTheme) {
  return getShelterSlotDiagnostic({
    theme,
    boxNeighbor: createShelterNeighbor("floor.tile", "sketch.box"),
    shapeNeighbor: createShelterNeighbor("floor.grossOutline", "sketch.shape"),
    motionKinds: ["entrance"],
    motionNeighbor: createShelterNeighbor(
      "floor.lift",
      "motion.entrance.easing",
    ),
  });
}

function _getHeaderSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  gross: number,
): SlotSpec[] {
  const grossDiag = _getGrossDiag(theme);
  return [
    {
      path: ["copy", "context"],
      text: input.copy.context,
      x: 60,
      y: 30,
      width: 840,
      size: 14,
      maxLines: 2,
    },
    {
      path: ["copy", "gross"],
      text: input.copy.gross,
      x: 60,
      y: 80,
      width: 330,
      size: 12,
      maxLines: 3,
      diagnostic: grossDiag,
    },
    {
      path: ["values", "gross"],
      text: String(gross),
      x: 410,
      y: 80,
      width: 70,
      size: 14,
      maxLines: 1,
      diagnostic: grossDiag,
    },
  ];
}

/**
 * Declares context, gross area, and four-role legend text slots for
 * `shelter-usable-area-capacity`.
 */
export function getShelterHeaderAndLegendSlots({
  input,
  theme,
  obstacles,
}: Readonly<HeaderLegendOptions>): WrappedTextSlot[] {
  const { gross, roleAreas } = getCapacityFromFloorTiles(input);
  const specs = [
    ..._getHeaderSpecs(input, theme, gross),
    ..._getRoleLegendSpecs(input, roleAreas),
  ];
  return specs.map((spec) => {
    return _buildClearedSlot(theme, obstacles, spec);
  });
}
