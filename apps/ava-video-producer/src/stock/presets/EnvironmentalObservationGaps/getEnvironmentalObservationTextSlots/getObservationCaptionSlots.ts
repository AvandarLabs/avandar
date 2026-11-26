import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  OBSERVATION_GAPS_ITEM,
  createObservationNeighbor,
  getObservationSlotDiagnostic,
} from "../EnvironmentalObservationGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EnvironmentalObservationGaps.schema";

const ACTION_LABEL_X = 600;

/** Clears an outer observation text slot against full-canvas obstacles. */
export function getObservationClearedOuterSlot<TSlot extends TextSlot>(
  slot: TSlot,
  obstacles: readonly StockObstacleBox[],
): TSlot {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
  };
}

function _getCheckCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  if (input.fieldChecks.length === 0) {
    return [];
  }
  const diagnostic = getObservationSlotDiagnostic({
    theme,
    motionNeighbor: createObservationNeighbor(
      "field.team",
      "motion.travel.easing",
    ),
    motionKinds: ["travel", "reveal"],
  });
  return [
    getObservationClearedOuterSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["copy", "fieldCheck"],
          input.copy.fieldCheck,
          32,
          347,
          190,
          12,
          4,
        ),
        ...diagnostic,
      },
      obstacles,
    ),
    getObservationClearedOuterSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["copy", "pointSupport"],
          input.copy.pointSupport,
          32,
          409,
          190,
          12,
          4,
        ),
        ...diagnostic,
      },
      obstacles,
    ),
  ];
}

function _getDecisionAndDisclaimerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const disclaimerDiagnostic = getObservationSlotDiagnostic({
    theme,
    shapeNeighbor:
      input.context === "globe-and-schematic-tile"
        ? createObservationNeighbor("context.globe", "sketch.shape")
        : undefined,
  });
  const decisionDiagnostic = getObservationSlotDiagnostic({
    theme,
    boxNeighbor: createObservationNeighbor("tile.cells", "sketch.box"),
    shapeNeighbor: createObservationNeighbor("tile.cloud", "sketch.shape"),
    motionNeighbor: createObservationNeighbor(
      "tile.unfold",
      "motion.travel.easing",
    ),
  });
  return [
    getObservationClearedOuterSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["copy", "disclaimer"],
          input.copy.disclaimer,
          32,
          252,
          190,
          12,
          6,
        ),
        ...disclaimerDiagnostic,
      },
      obstacles,
    ),
    getObservationClearedOuterSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["decision", "actorLabel"],
          input.decision.actorLabel,
          270,
          426,
          310,
          12,
          3,
        ),
        ...decisionDiagnostic,
      },
      obstacles,
    ),
    getObservationClearedOuterSlot(
      {
        ...getStockLabelSlot(
          theme,
          OBSERVATION_GAPS_ITEM,
          ["decision", "actionLabel"],
          input.decision.actionLabel,
          ACTION_LABEL_X,
          426,
          328,
          12,
          3,
        ),
        ...decisionDiagnostic,
      },
      obstacles,
    ),
  ];
}

/** Declares disclaimer, decision, and left-column field-check caption slots. */
export function getObservationCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return [
    ..._getDecisionAndDisclaimerSlots(input, theme, obstacles),
    ..._getCheckCaptionSlots(input, theme, obstacles),
  ];
}
