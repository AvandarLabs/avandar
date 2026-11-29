import { propNotEq } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  FRACTION_MATERIAL_ITEM,
  createFractionNeighbor,
  getFractionSlotDiagnostic,
  getFractionThemeMetrics,
  getFractionTimelineFromTheme,
  type FractionSlotDiagnostic,
} from "../FractionMaterialTranslationTextGeometry";
import { getFractionClearanceRelations } from "./getFractionClearanceRelations";
import {
  getFractionColumnNotationSlots,
  getFractionLearnerSlots,
  getFractionMaterialLabelSlots,
  type FractionBuildContext,
} from "./getFractionColumnSlots";
import { getFractionObstacleBoxes } from "./getFractionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../FractionMaterialTranslation.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getExposedMaterialDiagnostic(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): FractionSlotDiagnostic | undefined {
  const hasBox = input.representations.some(propNotEq("material", "counters"));
  return getFractionSlotDiagnostic({
    theme,
    ...(hasBox
      ? {
          boxNeighbor: createFractionNeighbor(
            "representations.material",
            "sketch.box",
          ),
        }
      : {}),
    shapeNeighbor: createFractionNeighbor(
      "representations.surface",
      "sketch.shape",
    ),
    motionKinds: ["travel", "reveal"],
    motionNeighbor: createFractionNeighbor(
      "representations.motion",
      "motion.travel.easing",
    ),
  });
}

function _getHeaderBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const lessonSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FRACTION_MATERIAL_ITEM,
      ["lessonLabel"],
      input.lessonLabel,
      480,
      54,
      850,
      18,
      1,
    ),
    anchor: "middle",
  };
  return input.showFractionNotation
    ? [
        lessonSlot,
        {
          ...getStockLabelSlot(
            theme,
            FRACTION_MATERIAL_ITEM,
            ["fractionNotation"],
            `${input.fraction.numerator} / ${input.fraction.denominator}`,
            480,
            109,
            850,
            28,
            1,
          ),
          anchor: "middle",
        },
      ]
    : [lessonSlot];
}

function _getHeaderSlots(
  context: Readonly<FractionBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, obstaclesByPose } = context;
  const bases = _getHeaderBaseSlots(input, theme);
  const hasBlankLearner = input.representations.some((representation) => {
    return representation.learnerLabel.trim().length === 0;
  });
  if (!hasBlankLearner) {
    return bases;
  }
  const allObstacles = obstaclesByPose.flat();
  const exposedDiagnostic = _getExposedMaterialDiagnostic(input, theme);
  return bases.map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: allObstacles,
      }),
      ...exposedDiagnostic,
    };
  });
}

function _getCaptionSlot(
  context: Readonly<FractionBuildContext>,
): WrappedTextSlot {
  const { input, theme, obstaclesByPose } = context;
  const captionBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      FRACTION_MATERIAL_ITEM,
      ["caption"],
      input.caption,
      480,
      566,
      850,
      14,
      2,
    ),
    anchor: "middle",
  };
  const hasInterveningText =
    input.showFractionNotation ||
    input.representations.some((representation) => {
      return representation.materialLabel.trim().length > 0;
    });
  if (hasInterveningText) {
    return captionBase;
  }
  return {
    ...captionBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(captionBase),
      initial: CANVAS_EDGES,
      obstacles: obstaclesByPose.flat(),
    }),
    ..._getExposedMaterialDiagnostic(input, theme),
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
 * Declares lesson heading, optional fraction notation, learner, moving
 * material, and caption slots for `fraction-material-translation`.
 */
export function getFractionMaterialTranslationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getFractionTimelineFromTheme(input, theme);
  const metrics = getFractionThemeMetrics(theme);
  const obstaclesByPose = timeline.map((pose) => {
    return getFractionObstacleBoxes(input, pose, metrics);
  });
  const context: FractionBuildContext = {
    input,
    theme,
    timeline,
    metrics,
    obstaclesByPose,
  };
  const slots = [
    ..._getHeaderSlots(context),
    ...getFractionLearnerSlots(context),
    ...getFractionMaterialLabelSlots(context),
    ...getFractionColumnNotationSlots(context),
    _getCaptionSlot(context),
  ];
  return withStockTextClearance(
    slots,
    getFractionClearanceRelations(input),
  ).map(_clampClearedSlot);
}
