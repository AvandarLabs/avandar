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
  BENEFIT_ITEM,
  createBenefitNeighbor,
  getBenefitSlotDiagnostic,
  getBenefitThemeMetrics,
  getBenefitTimelineFromTheme,
} from "../BenefitShortfallCorrectionTextGeometry";
import { getBenefitClearanceRelations } from "./getBenefitClearanceRelations";
import { getBenefitLegendSlots } from "./getBenefitLegendSlots";
import { getBenefitObstacleBoxes } from "./getBenefitObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../BenefitShortfallCorrection.schema";

type PrimaryLabelSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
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

function _getLowerPrimarySpecs(
  input: Readonly<Input>,
  hasCorrection: boolean,
): PrimaryLabelSpec[] {
  const rightLegendBlank =
    input.labels.correction.trim().length === 0 ||
    input.labels.unresolved.trim().length === 0;
  return [
    {
      fieldPath: ["people", "worker"],
      text: input.people.worker,
      x: 580,
      y: 84,
      width: 330,
      fontSize: 14,
      maxLines: 3,
      hasBoxNeighbor: rightLegendBlank,
      hasShapeNeighbor: hasCorrection || rightLegendBlank,
      hasMotionNeighbor: hasCorrection,
    },
    {
      fieldPath: ["unitLabel"],
      text: input.unitLabel,
      x: 48,
      y: 563,
      width: 864,
      fontSize: 16,
      maxLines: 1,
      hasBoxNeighbor: false,
      hasShapeNeighbor: true,
      hasMotionNeighbor: true,
    },
  ];
}

function _getPrimaryLabelSpecs(input: Readonly<Input>): PrimaryLabelSpec[] {
  const hasCorrection = input.payments.some((payment) => {
    return payment.correctionUnits > 0;
  });
  const participantBlank = input.people.participant.trim().length === 0;
  const workerBlank = input.people.worker.trim().length === 0;
  const leftLegendBlank =
    input.labels.stated.trim().length === 0 ||
    input.labels.received.trim().length === 0;
  const rightLegendBlank =
    input.labels.correction.trim().length === 0 ||
    input.labels.unresolved.trim().length === 0;
  return [
    {
      fieldPath: ["exampleLabel"],
      text: input.exampleLabel,
      x: 48,
      y: 38,
      width: 864,
      fontSize: 18,
      maxLines: 1,
      hasBoxNeighbor:
        (participantBlank && leftLegendBlank) ||
        (workerBlank && rightLegendBlank),
      hasShapeNeighbor: participantBlank || workerBlank,
      hasMotionNeighbor: workerBlank && hasCorrection,
    },
    {
      fieldPath: ["people", "participant"],
      text: input.people.participant,
      x: 48,
      y: 84,
      width: 330,
      fontSize: 14,
      maxLines: 3,
      hasBoxNeighbor: leftLegendBlank,
      hasShapeNeighbor: true,
      hasMotionNeighbor: false,
    },
    ..._getLowerPrimarySpecs(input, hasCorrection),
  ];
}

function _buildSpecSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<PrimaryLabelSpec>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    BENEFIT_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getBenefitSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createBenefitNeighbor("payment.tray", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createBenefitNeighbor("payment.envelope", "sketch.shape")
        : undefined,
      motionNeighbor: spec.hasMotionNeighbor
        ? createBenefitNeighbor("payment.tokens", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _getPaymentLabelSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return input.payments.map((payment, index) => {
    const y = 306 + index * 120;
    return _buildSpecSlot(
      theme,
      {
        fieldPath: ["payments", index, "label"],
        text: payment.label,
        x: 48,
        y: y + 24,
        width: 220,
        fontSize: 14,
        maxLines: 3,
        hasBoxNeighbor: true,
        hasShapeNeighbor: true,
        hasMotionNeighbor: true,
      },
      obstacles,
    );
  });
}

/**
 * Declares every checked label and quantity total slot for
 * `benefit-shortfall-correction`, clearing glyphs, pointers, trays, and tokens.
 */
export function getBenefitShortfallCorrectionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getBenefitTimelineFromTheme(input, theme);
  const metrics = getBenefitThemeMetrics(theme);
  const obstacles = getBenefitObstacleBoxes(input, timeline, metrics);
  const primarySlots = _getPrimaryLabelSpecs(input).map((spec) => {
    return _buildSpecSlot(theme, spec, obstacles);
  });
  const slots: TextSlot[] = [
    ...primarySlots,
    ..._getPaymentLabelSlots(input, theme, obstacles),
    ...getBenefitLegendSlots(input, theme, obstacles),
  ];
  return withStockTextClearance(slots, getBenefitClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
