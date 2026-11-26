import {
  getBoundsClearedOfObstacles,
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
  CONTOUR_SEDIMENT_ITEM,
  createContourNeighbor,
  getContourSlotDiagnostic,
  getContourThemeMetrics,
  getContourTimelineFromTheme,
} from "../ContourSedimentRetentionTextGeometry";
import { getContourClearanceRelations } from "./getContourClearanceRelations";
import { getContourObstacleBoxes } from "./getContourObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ContourSedimentRetention.schema";

type LabelSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  neighborMode: "upper" | "lower" | "footer";
};

function _getUpperSpecs(input: Readonly<Input>): LabelSpec[] {
  return [
    {
      fieldPath: ["boundary", "slopeLabel"],
      text: input.boundary.slopeLabel,
      x: 45,
      y: 32,
      width: 415,
      maxLines: 3,
      neighborMode: "upper",
    },
    {
      fieldPath: ["boundary", "periodLabel"],
      text: input.boundary.periodLabel,
      x: 500,
      y: 32,
      width: 415,
      maxLines: 3,
      neighborMode: "upper",
    },
    {
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 45,
      y: 78,
      width: 415,
      maxLines: 3,
      neighborMode: "upper",
    },
    {
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 500,
      y: 78,
      width: 415,
      maxLines: 3,
      neighborMode: "upper",
    },
    {
      fieldPath: ["intervention", "label"],
      text: input.intervention.label,
      x: 365,
      y: 430,
      width: 540,
      maxLines: 2,
      neighborMode: "lower",
    },
    {
      fieldPath: ["copy", "boundary"],
      text: input.copy.boundary,
      x: 710,
      y: 240,
      width: 200,
      maxLines: 3,
      neighborMode: "upper",
    },
  ];
}

function _getQuantitySpecs(input: Readonly<Input>): LabelSpec[] {
  const incoming = input.sediment.mobilizedKg;
  const retained = input.sediment.retainedKg;
  const exported = incoming - retained;
  const unit = input.copy.unit;
  const terms = [
    { labelKey: "mobilized", valueKey: "mobilizedValue", value: incoming },
    { labelKey: "retained", valueKey: "retainedValue", value: retained },
    { labelKey: "exported", valueKey: "exportedValue", value: exported },
  ] as const;
  return [
    ...terms.flatMap(({ labelKey, valueKey, value }, index) => {
      return [
        {
          fieldPath: ["copy", labelKey],
          text: input.copy[labelKey],
          x: 45 + index * 300,
          y: 470,
          width: 265,
          maxLines: 3,
          neighborMode: "lower" as const,
        },
        {
          fieldPath: ["sediment", valueKey],
          text: `${value} ${unit}`,
          x: 45 + index * 300,
          y: 520,
          width: 265,
          maxLines: 3,
          neighborMode: "lower" as const,
        },
      ];
    }),
    {
      fieldPath: ["sediment", "balance"],
      text: `${incoming} = ${retained} + ${exported} ${unit}`,
      x: 45,
      y: 560,
      width: 860,
      maxLines: 1,
      neighborMode: "footer",
    },
    {
      fieldPath: ["copy", "disclaimer"],
      text: input.copy.disclaimer,
      x: 45,
      y: 590,
      width: 860,
      maxLines: 1,
      neighborMode: "footer",
    },
  ];
}

function _buildLabelSlot(
  spec: Readonly<LabelSpec>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    CONTOUR_SEDIMENT_ITEM,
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
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getContourSlotDiagnostic({
      theme,
      boxNeighbor:
        spec.neighborMode === "upper"
          ? createContourNeighbor("contour.treatment", "sketch.box")
          : undefined,
      shapeNeighbor:
        spec.neighborMode !== "footer"
          ? createContourNeighbor("slope.ground", "sketch.shape")
          : undefined,
      motionNeighbor:
        spec.neighborMode === "upper"
          ? createContourNeighbor("contour.travel", "motion.travel.easing")
          : undefined,
    }),
  };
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
 * Declares all fourteen slope, decision, intervention, boundary, quantity, and
 * disclaimer text slots for `contour-sediment-retention`.
 */
export function getContourSedimentTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getContourTimelineFromTheme(input, theme);
  const metrics = getContourThemeMetrics(theme);
  const obstacles = getContourObstacleBoxes(input, timeline, metrics);
  const specs = [..._getUpperSpecs(input), ..._getQuantitySpecs(input)];
  const slots = specs.map((spec) => {
    return _buildLabelSlot(spec, theme, obstacles);
  });
  return withStockTextClearance(slots, getContourClearanceRelations()).map(
    _clampClearedSlot,
  );
}
