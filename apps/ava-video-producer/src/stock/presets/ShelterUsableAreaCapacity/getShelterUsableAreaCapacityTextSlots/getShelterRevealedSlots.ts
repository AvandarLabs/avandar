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

type RevealedSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  obstacles: readonly StockObstacleBox[];
};

type RevealedSlotSpec = Readonly<{
  path: readonly string[];
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  diagnostic?: ReturnType<typeof getShelterSlotDiagnostic>;
}>;

type Diagnostic = ReturnType<typeof getShelterSlotDiagnostic>;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: RevealedSlotSpec,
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

function _getMeasureStripSpecs(
  input: Readonly<Input>,
  usable: number,
  stripDiag: Diagnostic,
): RevealedSlotSpec[] {
  return [
    {
      path: ["copy", "usable"],
      text: input.copy.usable,
      x: 60,
      y: 350,
      width: 330,
      size: 12,
      maxLines: 3,
      diagnostic: stripDiag,
    },
    {
      path: ["values", "usable"],
      text: String(usable),
      x: 410,
      y: 350,
      width: 70,
      size: 14,
      maxLines: 1,
      diagnostic: stripDiag,
    },
    {
      path: ["copy", "benchmark"],
      text: input.copy.benchmark,
      x: 60,
      y: 445,
      width: 380,
      size: 12,
      maxLines: 3,
      diagnostic: stripDiag,
    },
  ];
}

function _getMeasureUnitSpecs(
  input: Readonly<Input>,
  revealDiag: Diagnostic,
): RevealedSlotSpec[] {
  return [
    {
      path: ["illustrativeAreaPerPlace"],
      text: String(input.illustrativeAreaPerPlace),
      x: 60,
      y: 498,
      width: 350,
      size: 16,
      maxLines: 1,
      diagnostic: revealDiag,
    },
    {
      path: ["copy", "areaUnit"],
      text: input.copy.areaUnit,
      x: 60,
      y: 535,
      width: 380,
      size: 12,
      maxLines: 3,
      diagnostic: revealDiag,
    },
  ];
}

function _getSummaryPairSpecs(
  labelPath: readonly string[],
  labelText: string,
  valuePath: readonly string[],
  valueText: string,
  x: number,
  topY: number,
  width: number,
  diagnostic: Diagnostic,
): RevealedSlotSpec[] {
  return [
    {
      path: labelPath,
      text: labelText,
      x,
      y: topY,
      width,
      size: 12,
      maxLines: 6,
      diagnostic,
    },
    {
      path: valuePath,
      text: valueText,
      x,
      y: topY + 108,
      width,
      size: 24,
      maxLines: 1,
      diagnostic,
    },
  ];
}

function _getSummaryTopSpecs(
  input: Readonly<Input>,
  values: ReturnType<typeof getCapacityFromFloorTiles>,
  diagnostic: Diagnostic,
): RevealedSlotSpec[] {
  return [
    ..._getSummaryPairSpecs(
      ["copy", "capacity"],
      input.copy.capacity,
      ["values", "equivalents"],
      String(values.equivalents),
      485,
      326,
      195,
      diagnostic,
    ),
    ..._getSummaryPairSpecs(
      ["copy", "demand"],
      input.copy.demand,
      ["registeredPeople"],
      String(input.registeredPeople),
      710,
      326,
      200,
      diagnostic,
    ),
  ];
}

function _getSummaryBottomSpecs(
  input: Readonly<Input>,
  values: ReturnType<typeof getCapacityFromFloorTiles>,
  diagnostic: Diagnostic,
): RevealedSlotSpec[] {
  return [
    ..._getSummaryPairSpecs(
      ["copy", "shortfall"],
      input.copy.shortfall,
      ["values", "shortfall"],
      String(values.shortfall),
      485,
      450,
      195,
      diagnostic,
    ),
    ..._getSummaryPairSpecs(
      ["copy", "spare"],
      input.copy.spare,
      ["values", "spare"],
      String(values.spare),
      710,
      450,
      200,
      diagnostic,
    ),
  ];
}

/**
 * Declares revealed usable-measure and capacity-summary slots for
 * `shelter-usable-area-capacity`, cleared against obstacles when `reveal > 0`.
 */
export function getShelterRevealedSlots({
  input,
  theme,
  obstacles,
}: Readonly<RevealedSlotOptions>): WrappedTextSlot[] {
  const values = getCapacityFromFloorTiles(input);
  const stripDiag = getShelterSlotDiagnostic({
    theme,
    boxNeighbor: createShelterNeighbor("floor.sleepingStrip", "sketch.box"),
    shapeNeighbor: createShelterNeighbor("place.divisions", "sketch.shape"),
    motionKinds: ["entrance", "reveal"],
    motionNeighbor: createShelterNeighbor(
      "usable.measures",
      "motion.reveal.easing",
    ),
  });
  const revealDiag = getShelterSlotDiagnostic({
    theme,
    motionKinds: ["reveal"],
    motionNeighbor: createShelterNeighbor(
      "usable.measures",
      "motion.reveal.easing",
    ),
  });
  const summaryDiag = getShelterSlotDiagnostic({
    theme,
    motionKinds: ["reveal"],
    motionNeighbor: createShelterNeighbor(
      "capacity.summary",
      "motion.reveal.easing",
    ),
  });
  const specs = [
    ..._getMeasureStripSpecs(input, values.usable, stripDiag),
    ..._getMeasureUnitSpecs(input, revealDiag),
    ..._getSummaryTopSpecs(input, values, summaryDiag),
    ..._getSummaryBottomSpecs(input, values, summaryDiag),
  ];
  return specs.map((spec) => {
    return _buildClearedSlot(theme, obstacles, spec);
  });
}
