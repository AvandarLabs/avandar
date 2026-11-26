import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  FRACTION_MATERIAL_ITEM,
  getFractionThemeMetrics,
  getFractionTimelineFromTheme,
} from "../FractionMaterialTranslationTextGeometry";
import { getFractionClearanceRelations } from "./getFractionClearanceRelations";
import {
  getFractionColumnNotationSlots,
  getFractionLearnerSlots,
  getFractionMaterialLabelSlots,
  type FractionBuildContext,
} from "./getFractionColumnSlots";
import { getFractionObstaclesForPose } from "./getFractionObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../FractionMaterialTranslation.schema";

function _getHeaderSlots(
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
  if (!input.showFractionNotation) {
    return [lessonSlot];
  }
  return [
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
  ];
}

function _getCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return {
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
    return getFractionObstaclesForPose(input, pose, metrics);
  });
  const context: FractionBuildContext = {
    input,
    theme,
    timeline,
    metrics,
    obstaclesByPose,
  };
  const slots = [
    ..._getHeaderSlots(input, theme),
    ...getFractionLearnerSlots(context),
    ...getFractionMaterialLabelSlots(context),
    ...getFractionColumnNotationSlots(context),
    _getCaptionSlot(input, theme),
  ];
  return withStockTextClearance(
    slots,
    getFractionClearanceRelations(input),
  ).map(_clampClearedSlot);
}
