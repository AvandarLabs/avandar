import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SATCHEL_ITEM,
  createSatchelNeighbor,
  getSatchelSlotDiagnostic,
} from "../SchoolCostSatchelTextGeometry";
import { getSatchelObstacleBoxes } from "./getSatchelObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SchoolCostSatchel.schema";
import type { SatchelBuildContext } from "./getSatchelExpenseSlots";

type StaticDiagnosticConfig = {
  hasBagBox?: boolean;
  shapeId: string;
  motionId: string;
  motionToken: string;
  motionKinds: ReadonlyArray<"entrance" | "travel" | "reveal">;
};

type StaticLabelSpec = {
  fieldPath: ReadonlyArray<string | number>;
  slotId?: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  anchor?: "start" | "middle" | "end";
  diagnostic: StaticDiagnosticConfig;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

const PERIOD_CONFIG: StaticDiagnosticConfig = {
  hasBagBox: true,
  shapeId: "satchel.setting",
  motionId: "satchel.opening",
  motionToken: "motion.entrance.easing",
  motionKinds: ["entrance", "travel"],
};

const UNIT_CONFIG: StaticDiagnosticConfig = {
  shapeId: "satchel.worksurface",
  motionId: "satchel.expenseTravel",
  motionToken: "motion.travel.easing",
  motionKinds: ["travel"],
};

const SCHOOL_CONFIG: StaticDiagnosticConfig = {
  shapeId: "satchel.school",
  motionId: "satchel.opening",
  motionToken: "motion.entrance.easing",
  motionKinds: ["entrance"],
};

const LEARNER_CONFIG: StaticDiagnosticConfig = {
  hasBagBox: true,
  shapeId: "satchel.ground",
  motionId: "satchel.opening",
  motionToken: "motion.entrance.easing",
  motionKinds: ["entrance"],
};

const REVEAL_CONFIG: StaticDiagnosticConfig = {
  shapeId: "satchel.totalBracket",
  motionId: "satchel.totalReveal",
  motionToken: "motion.reveal.easing",
  motionKinds: ["reveal"],
};

function _intersectStaticSlot(
  context: Readonly<SatchelBuildContext>,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const bands = getStockSlotLineBounds(baseSlot);
  return context.timeline.reduce<StockTextRectangle>((current, pose) => {
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles: getSatchelObstacleBoxes(context.input, pose, context.metrics),
    });
    return getIntersectedStockBounds(current, cleared);
  }, STOCK_TEXT_CANVAS);
}

function _buildStaticSlot(
  context: Readonly<SatchelBuildContext>,
  spec: Readonly<StaticLabelSpec>,
): WrappedTextSlot {
  const label = getStockLabelSlot(
    context.theme,
    SATCHEL_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const base: WrappedTextSlot = {
    ...label,
    ...(spec.slotId ? { slotId: spec.slotId } : {}),
    ...(spec.anchor ? { anchor: spec.anchor } : {}),
  };
  const { diagnostic } = spec;
  return {
    ...base,
    availableBounds: _intersectStaticSlot(context, base),
    ...getSatchelSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: diagnostic.hasBagBox
        ? createSatchelNeighbor("satchel.bag", "sketch.box")
        : undefined,
      shapeNeighbor: createSatchelNeighbor(diagnostic.shapeId, "sketch.shape"),
      motionNeighbor: createSatchelNeighbor(
        diagnostic.motionId,
        diagnostic.motionToken,
      ),
      motionKinds: diagnostic.motionKinds,
    }),
  };
}

function _getUpperSpecs(input: Readonly<Input>): StaticLabelSpec[] {
  return [
    {
      fieldPath: ["periodLabel"],
      text: input.periodLabel,
      x: 480,
      y: 52,
      width: 830,
      fontSize: 18,
      maxLines: 2,
      anchor: "middle",
      diagnostic: PERIOD_CONFIG,
    },
    {
      fieldPath: ["unitLabel"],
      text: input.unitLabel,
      x: 600,
      y: 120,
      width: 570,
      fontSize: 14,
      maxLines: 1,
      anchor: "middle",
      diagnostic: UNIT_CONFIG,
    },
    {
      fieldPath: ["sceneLabels", "school"],
      text: input.sceneLabels.school,
      x: 140,
      y: 100,
      width: 180,
      fontSize: 14,
      maxLines: 3,
      anchor: "middle",
      diagnostic: SCHOOL_CONFIG,
    },
  ];
}

function _getLearnerSpec(input: Readonly<Input>): StaticLabelSpec {
  return {
    fieldPath: ["sceneLabels", "learner"],
    text: input.sceneLabels.learner,
    x: 180,
    y: 347,
    width: 230,
    fontSize: 14,
    maxLines: 3,
    anchor: "middle",
    diagnostic: LEARNER_CONFIG,
  };
}

const UNSHIELDED_TOTAL_CONFIG: StaticDiagnosticConfig = {
  hasBagBox: true,
  shapeId: "satchel.totalBracket",
  motionId: "satchel.totalReveal",
  motionToken: "motion.reveal.easing",
  motionKinds: ["reveal", "entrance"],
};

function _getRevealSpecs(
  input: Readonly<Input>,
  total: number,
): StaticLabelSpec[] {
  const hasLearnerLabel = input.sceneLabels.learner.trim().length > 0;
  return [
    {
      fieldPath: ["sceneLabels", "total"],
      text: input.sceneLabels.total,
      x: 95,
      y: 505,
      width: 230,
      fontSize: 16,
      maxLines: 3,
      diagnostic: hasLearnerLabel ? REVEAL_CONFIG : UNSHIELDED_TOTAL_CONFIG,
    },
    {
      fieldPath: ["expenses"],
      slotId: "total",
      text: String(total),
      x: 624,
      y: 538,
      width: 240,
      fontSize: 28,
      maxLines: 1,
      anchor: "middle",
      diagnostic: REVEAL_CONFIG,
    },
    {
      fieldPath: ["caption"],
      text: input.caption,
      x: 480,
      y: 573,
      width: 850,
      fontSize: 14,
      maxLines: 2,
      anchor: "middle",
      diagnostic: REVEAL_CONFIG,
    },
  ];
}

/** Declares upper heading and lower learner/total/caption slots for satchel. */
export function getSatchelStaticSlots(context: Readonly<SatchelBuildContext>): {
  upperSlots: WrappedTextSlot[];
  lowerSlots: WrappedTextSlot[];
} {
  return {
    upperSlots: _getUpperSpecs(context.input).map((spec) => {
      return _buildStaticSlot(context, spec);
    }),
    lowerSlots: [
      _buildStaticSlot(context, _getLearnerSpec(context.input)),
      ..._getRevealSpecs(context.input, context.total).map((spec) => {
        return _buildStaticSlot(context, spec);
      }),
    ],
  };
}
