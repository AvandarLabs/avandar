import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  CARBON_STORAGE_ITEM,
  createCarbonNeighbor,
  getCarbonSlotDiagnostic,
  type CarbonFramePose,
  type CarbonThemeMetrics,
} from "../CarbonStorageAccountingTextGeometry";
import { getCarbonPhysicalObstacles } from "./getCarbonObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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
  hasBoxNeighbor: boolean;
}>;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildPhysicalSpecs(input: Readonly<Input>): PhysicalSlotSpec[] {
  const retained =
    input.capture.capturedTonnesCO2 - input.capture.releasedTonnesCO2;
  return [
    {
      slotId: "copy.air",
      fieldPath: ["copy", "air"],
      text: input.copy.air,
      x: 50,
      y: 230,
      width: 130,
      maxLines: 5,
      hasBoxNeighbor: false,
    },
    {
      slotId: "copy.capture",
      fieldPath: ["copy", "capture"],
      text: input.copy.capture,
      x: 195,
      y: 225,
      width: 155,
      maxLines: 4,
      hasBoxNeighbor: true,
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
      hasBoxNeighbor: true,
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
      hasBoxNeighbor: false,
    },
    {
      slotId: "copy.released",
      fieldPath: ["copy", "released"],
      text: input.copy.released,
      x: 365,
      y: 225,
      width: 135,
      maxLines: 5,
      hasBoxNeighbor: false,
    },
    {
      slotId: "capture.releasedTonnesCO2",
      fieldPath: ["capture", "releasedTonnesCO2"],
      text: String(input.capture.releasedTonnesCO2),
      x: 365,
      y: 310,
      width: 135,
      maxLines: 3,
      hasBoxNeighbor: false,
    },
    {
      slotId: "copy.releasedMassUnit",
      fieldPath: ["copy", "massUnit"],
      text: input.copy.massUnit,
      x: 365,
      y: 390,
      width: 150,
      maxLines: 1,
      hasBoxNeighbor: true,
    },
    {
      slotId: "copy.retained",
      fieldPath: ["copy", "retained"],
      text: input.copy.retained,
      x: 50,
      y: 446,
      width: 185,
      maxLines: 4,
      hasBoxNeighbor: true,
    },
    {
      slotId: "capture.retainedTonnesCO2",
      fieldPath: ["capture", "capturedTonnesCO2"],
      text: String(retained),
      x: 50,
      y: 512,
      width: 185,
      maxLines: 3,
      hasBoxNeighbor: true,
    },
    {
      slotId: "copy.retainedMassUnit",
      fieldPath: ["copy", "massUnit"],
      text: input.copy.massUnit,
      x: 50,
      y: 548,
      width: 185,
      maxLines: 1,
      hasBoxNeighbor: true,
    },
  ];
}

/** Declares physical capture, release, and retained mass text slots. */
export function getCarbonPhysicalSlots(
  context: Readonly<CarbonBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const obstacles = getCarbonPhysicalObstacles(input, timeline, metrics);
  return _buildPhysicalSpecs(input).map((spec) => {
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
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles,
      }),
      ...getCarbonSlotDiagnostic({
        theme,
        boxNeighbor: spec.hasBoxNeighbor
          ? createCarbonNeighbor("physical.vessel", "sketch.box")
          : undefined,
        shapeNeighbor: createCarbonNeighbor("physical.ribbons", "sketch.shape"),
        motionNeighbor: createCarbonNeighbor(
          "physical.transfer",
          "motion.travel.easing",
        ),
      }),
    };
  });
}
