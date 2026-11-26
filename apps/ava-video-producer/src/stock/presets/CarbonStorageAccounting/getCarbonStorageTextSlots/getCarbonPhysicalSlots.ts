import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CARBON_CANVAS_EDGES,
  CARBON_STORAGE_ITEM,
  createCarbonNeighbor,
  getCarbonSlotDiagnostic,
  type CarbonFramePose,
  type CarbonThemeMetrics,
} from "../CarbonStorageAccountingTextGeometry";
import {
  getCarbonPhysicalBoxObstacles,
  getCarbonPhysicalObstacles,
} from "./getCarbonObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CarbonStorageAccounting.schema";

/** Shared theme, timeline, and ribbon metrics for Carbon Storage builders. */
export type CarbonBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly CarbonFramePose[];
  metrics: Readonly<CarbonThemeMetrics>;
};

type PhysicalSlotSpec = Readonly<{
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  anchor?: "end";
}>;

function _boundsMatch(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): boolean {
  return (
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6 &&
    Math.abs(first.width - second.width) < 1e-6 &&
    Math.abs(first.height - second.height) < 1e-6
  );
}

function _createCaptureSpecs(input: Readonly<Input>): PhysicalSlotSpec[] {
  return [
    {
      slotId: "copy.air",
      fieldPath: ["copy", "air"],
      text: input.copy.air,
      x: 50,
      y: 230,
      width: 130,
      maxLines: 5,
    },
    {
      slotId: "copy.capture",
      fieldPath: ["copy", "capture"],
      text: input.copy.capture,
      x: 195,
      y: 225,
      width: 155,
      maxLines: 4,
    },
    {
      slotId: "capture.capturedTonnesCO2",
      fieldPath: ["capture", "capturedTonnesCO2"],
      text: String(input.capture.capturedTonnesCO2),
      x: 236,
      y: 386,
      width: 185,
      maxLines: 3,
      anchor: "end",
    },
    {
      slotId: "copy.capturedMassUnit",
      fieldPath: ["copy", "massUnit"],
      text: input.copy.massUnit,
      x: 236,
      y: 422,
      width: 185,
      maxLines: 1,
      anchor: "end",
    },
  ];
}

function _createReleasedSpecs(input: Readonly<Input>): PhysicalSlotSpec[] {
  return [
    {
      slotId: "copy.released",
      fieldPath: ["copy", "released"],
      text: input.copy.released,
      x: 365,
      y: 225,
      width: 135,
      maxLines: 5,
    },
    {
      slotId: "capture.releasedTonnesCO2",
      fieldPath: ["capture", "releasedTonnesCO2"],
      text: String(input.capture.releasedTonnesCO2),
      x: 365,
      y: 310,
      width: 135,
      maxLines: 3,
    },
    {
      slotId: "copy.releasedMassUnit",
      fieldPath: ["copy", "massUnit"],
      text: input.copy.massUnit,
      x: 365,
      y: 390,
      width: 150,
      maxLines: 1,
    },
  ];
}

function _createRetainedSpecs(input: Readonly<Input>): PhysicalSlotSpec[] {
  const retained =
    input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
  return [
    {
      slotId: "copy.retained",
      fieldPath: ["copy", "retained"],
      text: input.copy.retained,
      x: 50,
      y: 446,
      width: 185,
      maxLines: 4,
    },
    {
      slotId: "capture.retainedTonnesCO2",
      fieldPath: ["capture", "capturedTonnesCO2"],
      text: String(retained),
      x: 50,
      y: 512,
      width: 185,
      maxLines: 3,
    },
    {
      slotId: "copy.retainedMassUnit",
      fieldPath: ["copy", "massUnit"],
      text: input.copy.massUnit,
      x: 50,
      y: 548,
      width: 185,
      maxLines: 1,
    },
  ];
}

function _hasBoxTightening(
  baseSlot: WrappedTextSlot,
  boxObstacles: readonly StockObstacleBox[],
): boolean {
  const bands = getStockSlotLineBounds(baseSlot);
  const canvasOnly = getBoundsClearedOfObstacles({
    bands,
    initial: CARBON_CANVAS_EDGES,
    obstacles: [],
  });
  const boxCleared = getBoundsClearedOfObstacles({
    bands,
    initial: CARBON_CANVAS_EDGES,
    obstacles: boxObstacles,
  });
  return !_boundsMatch(boxCleared, canvasOnly);
}

function _createOnePhysicalSlot(
  theme: ResolvedVideoTheme,
  spec: PhysicalSlotSpec,
  allObstacles: readonly StockObstacleBox[],
  boxObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      12,
      spec.maxLines,
    ),
    slotId: spec.slotId,
    anchor: spec.anchor,
  };
  const hasBoxNeighbor = _hasBoxTightening(baseSlot, boxObstacles);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CARBON_CANVAS_EDGES,
      obstacles: allObstacles,
    }),
    ...getCarbonSlotDiagnostic({
      theme,
      boxNeighbor: hasBoxNeighbor
        ? createCarbonNeighbor("physical.vessel", "sketch.box")
        : undefined,
      shapeNeighbor: createCarbonNeighbor("physical.ribbons", "sketch.shape"),
      motionNeighbor: createCarbonNeighbor(
        "physical.transfer",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares physical capture, release, and retained mass text slots. */
export function getCarbonPhysicalSlots(
  context: Readonly<CarbonBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const allObstacles = getCarbonPhysicalObstacles(input, timeline, metrics);
  const boxObstacles = getCarbonPhysicalBoxObstacles(metrics);
  const specs = [
    ..._createCaptureSpecs(input),
    ..._createReleasedSpecs(input),
    ..._createRetainedSpecs(input),
  ];
  return specs.map((spec) => {
    return _createOnePhysicalSlot(theme, spec, allObstacles, boxObstacles);
  });
}
