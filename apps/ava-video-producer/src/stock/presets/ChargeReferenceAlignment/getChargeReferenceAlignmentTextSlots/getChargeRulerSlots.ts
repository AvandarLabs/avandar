import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  CHARGE_ALIGNMENT_ITEM,
  createChargeNeighbor,
  formatChargeAmount,
  formatChargeDifference,
  getChargeRulerPlacement,
  getChargeSlotDiagnostic,
} from "../ChargeReferenceAlignmentTextGeometry";
import { getComparisonFromInput } from "../getComparisonFromInput";
import {
  CHARGE_CANVAS_EDGES,
  type ChargeBuildContext,
} from "./getChargeContextSlots";
import { getChargeObstacleBoxes } from "./getChargeObstacleBoxes";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

type StaticSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  slotId?: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

function _buildClearedLabelSlot(
  context: Readonly<ChargeBuildContext>,
  spec: Readonly<StaticSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline } = context;
  const label = getStockLabelSlot(
    theme,
    CHARGE_ALIGNMENT_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const baseSlot: WrappedTextSlot = spec.slotId
    ? { ...label, slotId: spec.slotId }
    : label;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline.flatMap((pose) => {
    return getChargeObstacleBoxes({ input, pose });
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CHARGE_CANVAS_EDGES,
      obstacles,
    }),
    ...getChargeSlotDiagnostic({
      theme,
      boxNeighbor: spec.boxNeighbor,
      shapeNeighbor: spec.shapeNeighbor,
      motionNeighbor: spec.motionNeighbor,
    }),
  };
}

function _getTopHeaderSpecs(
  context: Readonly<ChargeBuildContext>,
): StaticSlotSpec[] {
  const { input } = context;
  const box = createChargeNeighbor("context.window", "sketch.box");
  const ruler = createChargeNeighbor("ruler.axis", "sketch.shape");
  const motion = createChargeNeighbor(
    "context.registration",
    "motion.travel.easing",
  );
  const base = { width: 320, fontSize: 16 as const, maxLines: 3 };
  return [
    {
      ...base,
      fieldPath: ["copy", "invoice"],
      text: input.copy.invoice,
      x: 260,
      y: 65,
      boxNeighbor: box,
    },
    {
      ...base,
      fieldPath: ["copy", "reference"],
      text: input.copy.reference,
      x: 610,
      y: 65,
      boxNeighbor: box,
      motionNeighbor: motion,
    },
    {
      fieldPath: ["reference", "sourceLabel"],
      text: input.reference.sourceLabel,
      x: 610,
      y: 350,
      width: 285,
      fontSize: 12,
      maxLines: 3,
      boxNeighbor: box,
      shapeNeighbor: ruler,
      motionNeighbor: motion,
    },
  ];
}

function _getLowerCaptionSpecs(
  context: Readonly<ChargeBuildContext>,
): StaticSlotSpec[] {
  const { input } = context;
  const { isMatched } = getComparisonFromInput(input);
  const box = createChargeNeighbor("context.window", "sketch.box");
  const ruler = createChargeNeighbor("ruler.axis", "sketch.shape");
  const rulerMotion = isMatched
    ? createChargeNeighbor("ruler.progress", "motion.travel.easing")
    : undefined;
  const statusKey = isMatched ? "matched" : "unmatched";
  return [
    {
      fieldPath: ["money", "currencyLabel"],
      text: input.money.currencyLabel,
      x: 60,
      y: 395,
      width: 260,
      fontSize: 12,
      maxLines: 1,
      shapeNeighbor: ruler,
      motionNeighbor: rulerMotion,
    },
    {
      fieldPath: ["copy", statusKey],
      text: input.copy[statusKey],
      x: 60,
      y: 355,
      width: 500,
      fontSize: 14,
      maxLines: 2,
      boxNeighbor: box,
      shapeNeighbor: ruler,
      motionNeighbor: rulerMotion,
    },
  ];
}

function _getFooterSpecs(
  context: Readonly<ChargeBuildContext>,
): StaticSlotSpec[] {
  const { input } = context;
  const { isMatched } = getComparisonFromInput(input);
  const shapeNeighbor = createChargeNeighbor("ruler.axis", "sketch.shape");
  const motionNeighbor = isMatched
    ? createChargeNeighbor("ruler.progress", "motion.travel.easing")
    : undefined;
  return [
    {
      fieldPath: ["copy", "review"],
      text: input.copy.review,
      x: 60,
      y: 553,
      width: 840,
      fontSize: 14,
      maxLines: 1,
      shapeNeighbor,
      motionNeighbor,
    },
    {
      fieldPath: ["copy", "example"],
      text: input.copy.example,
      x: 60,
      y: 582,
      width: 840,
      fontSize: 12,
      maxLines: 1,
      shapeNeighbor,
      motionNeighbor,
    },
  ];
}

function _getDifferenceSpecs(
  context: Readonly<ChargeBuildContext>,
  diffValue: number,
): StaticSlotSpec[] {
  const { input } = context;
  const bracketNeighbor = createChargeNeighbor(
    "difference.bracket",
    "sketch.shape",
  );
  const rulerMotion = createChargeNeighbor(
    "ruler.progress",
    "motion.travel.easing",
  );
  return [
    {
      fieldPath: ["copy", "difference"],
      text: input.copy.difference,
      x: 60,
      y: 525,
      width: 520,
      fontSize: 14,
      maxLines: 1,
      shapeNeighbor: bracketNeighbor,
      motionNeighbor: rulerMotion,
    },
    {
      fieldPath: ["copy", "difference"],
      slotId: "comparison.difference",
      text: formatChargeDifference(diffValue, input.money.minorUnitsPerUnit),
      x: 620,
      y: 525,
      width: 270,
      fontSize: 16,
      maxLines: 1,
      shapeNeighbor: bracketNeighbor,
      motionNeighbor: rulerMotion,
    },
  ];
}

function _getRulerSpecs(
  context: Readonly<ChargeBuildContext>,
): StaticSlotSpec[] {
  const { input } = context;
  const comparison = getComparisonFromInput(input);
  const rulerNeighbor = createChargeNeighbor("ruler.axis", "sketch.shape");
  const rulerMotion = createChargeNeighbor(
    "ruler.progress",
    "motion.travel.easing",
  );
  const amounts = [comparison.billed, comparison.reference];
  const rulerSpecs: StaticSlotSpec[] = amounts.map((total, index) => {
    const { labelX, labelY } = getChargeRulerPlacement(
      comparison.isMatched,
      index,
    );
    return {
      fieldPath: [index === 0 ? "invoice" : "reference", "unitPriceMinor"],
      slotId: `rulers.${index}.amount`,
      text: formatChargeAmount(total, input.money.minorUnitsPerUnit),
      x: labelX,
      y: labelY,
      width: 200,
      fontSize: 14,
      maxLines: 1,
      shapeNeighbor: rulerNeighbor,
      motionNeighbor: comparison.isMatched ? rulerMotion : undefined,
    };
  });
  if (!comparison.isMatched || !input.showDifference) {
    return rulerSpecs;
  }
  return [
    ...rulerSpecs,
    ..._getDifferenceSpecs(context, comparison.difference ?? 0),
  ];
}

/** Declares top-level captions, ruler totals, and eligible difference slots. */
export function getChargeRulerSlots(
  context: Readonly<ChargeBuildContext>,
): WrappedTextSlot[] {
  return [
    ..._getTopHeaderSpecs(context),
    ..._getLowerCaptionSpecs(context),
    ..._getFooterSpecs(context),
    ..._getRulerSpecs(context),
  ].map((spec) => {
    return _buildClearedLabelSlot(context, spec);
  });
}
