import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { OBSERVATION_GAPS_ITEM } from "../EnvironmentalObservationGapsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EnvironmentalObservationGaps.schema";

const ACTION_LABEL_X = 600;

function _getCheckCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (input.fieldChecks.length === 0) {
    return [];
  }
  return [
    getStockLabelSlot(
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
    getStockLabelSlot(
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
  ];
}

function _getDecisionAndDisclaimerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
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
    getStockLabelSlot(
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
    getStockLabelSlot(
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
  ];
}

/** Declares disclaimer, decision, and left-column field-check caption slots. */
export function getObservationCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    ..._getDecisionAndDisclaimerSlots(input, theme),
    ..._getCheckCaptionSlots(input, theme),
  ];
}
