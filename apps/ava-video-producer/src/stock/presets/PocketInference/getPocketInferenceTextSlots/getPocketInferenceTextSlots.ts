import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createPocketNeighbor,
  getPocketSlotDiagnostic,
  getPocketThemeMetrics,
  getPocketTimelineFromTheme,
  POCKET_UNIT_HALF_STROKE,
  type PocketThemeMetrics,
} from "../PocketInferenceTextGeometry";
import { getPocketCartridgeSlots } from "./getPocketCartridgeSlots";
import { getPocketClearanceRelations } from "./getPocketClearanceRelations";
import { getPocketInputSlots } from "./getPocketInputSlots";
import { getPocketResponseSlots } from "./getPocketResponseSlots";
import {
  createPocketBaseSlot,
  getPocketEdgesFromRectangle,
} from "./getPocketSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PocketInference.schema";

type CopySlotSeed = {
  fieldPath: readonly string[];
  text: string;
  y: number;
  hasBoxNeighbor: boolean;
  shapeNeighborId?: string;
};

const LAPTOP_BASE_OBSTACLE: StockObstacleBox = {
  xMin: 112 - POCKET_UNIT_HALF_STROKE,
  xMax: 848 + POCKET_UNIT_HALF_STROKE,
  yMin: 504 - POCKET_UNIT_HALF_STROKE,
  yMax: 512 + POCKET_UNIT_HALF_STROKE,
};

function _getCopyObstacles(
  input: Readonly<Input>,
  metrics: Readonly<PocketThemeMetrics>,
): StockObstacleBox[] {
  const casingObstacle: StockObstacleBox = {
    xMin: metrics.deviceX - metrics.defaultHalf,
    xMax: metrics.deviceX + metrics.deviceWidth + metrics.defaultHalf,
    yMin: 90 - metrics.defaultHalf,
    yMax: 504 + metrics.defaultHalf,
  };
  if (input.deviceShape === "laptop") {
    return [casingObstacle, LAPTOP_BASE_OBSTACLE];
  }
  const notchObstacle: StockObstacleBox = {
    xMin: input.deviceShape === "phone" ? 438 : 466,
    xMax: input.deviceShape === "phone" ? 522 : 494,
    yMin: 100 - metrics.emphasisHalf,
    yMax: 100 + metrics.emphasisHalf,
  };
  return [casingObstacle, notchObstacle];
}

function _createCopySlot(
  seed: Readonly<CopySlotSeed>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const diagnostic = getPocketSlotDiagnostic({
    theme,
    boxNeighbor: seed.hasBoxNeighbor
      ? createPocketNeighbor("device.casing", "sketch.box")
      : undefined,
    shapeNeighbor: seed.shapeNeighborId
      ? createPocketNeighbor(seed.shapeNeighborId, "sketch.shape")
      : undefined,
    motionNeighbor: createPocketNeighbor(
      "model.cartridge",
      "motion.reveal.easing",
    ),
  });
  const baseSlot = createPocketBaseSlot(
    {
      fieldPath: seed.fieldPath,
      text: seed.text,
      x: 480,
      y: seed.y,
      width: 700,
      fontSize: 14,
      maxLines: 2,
      anchor: "middle",
    },
    theme,
    diagnostic,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: getPocketEdgesFromRectangle(STOCK_TEXT_CANVAS),
      obstacles,
    }),
  };
}

function _getCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<PocketThemeMetrics>,
): WrappedTextSlot[] {
  const obstacles = _getCopyObstacles(input, metrics);
  const isBoundaryBlank = input.copy.boundary.trim().length === 0;
  const isLaptop = input.deviceShape === "laptop";
  const seeds: CopySlotSeed[] = [
    {
      fieldPath: ["copy", "device"],
      text: input.copy.device,
      y: 58,
      hasBoxNeighbor: true,
      shapeNeighborId: isLaptop ? undefined : "device.notch",
    },
    {
      fieldPath: ["copy", "boundary"],
      text: input.copy.boundary,
      y: 532,
      hasBoxNeighbor: true,
      shapeNeighborId: isLaptop ? "device.laptopBase" : undefined,
    },
    {
      fieldPath: ["copy", "example"],
      text: input.copy.example,
      y: 580,
      hasBoxNeighbor: isBoundaryBlank,
      shapeNeighborId:
        isBoundaryBlank && isLaptop ? "device.laptopBase" : undefined,
    },
  ];
  return seeds.map((seed) => {
    return _createCopySlot(seed, theme, obstacles);
  });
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

/**
 * Declares every painted text slot in `pocket-inference` from authored input
 * and resolved theme tokens without importing React or renderer motion hooks.
 */
export function getPocketInferenceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const metrics = getPocketThemeMetrics(input, theme);
  const timeline = getPocketTimelineFromTheme(theme);
  const context = { input, theme, metrics, timeline };
  const rawSlots = [
    ..._getCopySlots(input, theme, metrics),
    ...getPocketCartridgeSlots(context),
    ...getPocketInputSlots(context),
    ...getPocketResponseSlots(context),
  ];
  return withStockTextClearance(
    rawSlots,
    getPocketClearanceRelations(input),
  ).map(_clampClearedSlot);
}
