import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../RejectAndReplace.schema";
import type { RejectFramePose } from "../RejectAndReplaceTextGeometry";

/** Authored geometry and visibility descriptor for one option column slot. */
export type OptionSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  settledX: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isReplacement: boolean;
  isVisible: (pose: Readonly<RejectFramePose>) => boolean;
};

function _createDecisionSpec(
  input: Readonly<Input>,
  isReplacement: boolean,
): OptionSlotSpec {
  const decisionKey = isReplacement ? "selected" : "rejected";
  return {
    slotId: `decisionLabels.${decisionKey}`,
    fieldPath: ["decisionLabels", decisionKey],
    text: input.decisionLabels[decisionKey],
    settledX: isReplacement ? 480 : 156,
    y: 239,
    width: 216,
    fontSize: 14,
    maxLines: 2,
    isReplacement,
    isVisible: (pose) => {
      return isReplacement
        ? pose.replacementDecisionVisible
        : pose.rejectedDecisionVisible;
    },
  };
}

function _getColumnSpecs(
  input: Readonly<Input>,
  isReplacement: boolean,
): OptionSlotSpec[] {
  const option = isReplacement ? input.replacement : input.rejected;
  const optionKey = isReplacement ? "replacement" : "rejected";
  const settledX = isReplacement ? 480 : 156;
  return [
    _createDecisionSpec(input, isReplacement),
    {
      slotId: `${optionKey}.label`,
      fieldPath: [optionKey, "label"],
      text: option.label,
      settledX,
      y: 325,
      width: 216,
      fontSize: 18,
      maxLines: 3,
      isReplacement,
      isVisible: (pose) => {
        return isReplacement ? pose.replacementVisible : pose.rejectedVisible;
      },
    },
    {
      slotId: `${optionKey}.reason`,
      fieldPath: [optionKey, "reason"],
      text: option.reason,
      settledX,
      y: 420,
      width: 272,
      fontSize: 16,
      maxLines: 4,
      isReplacement,
      isVisible: (pose) => {
        return isReplacement
          ? pose.replacementReasonVisible
          : pose.rejectedReasonVisible;
      },
    },
  ];
}

/** Returns all six rejected and replacement option slot specifications. */
export function getRejectOptionSpecs(input: Readonly<Input>): OptionSlotSpec[] {
  return [..._getColumnSpecs(input, false), ..._getColumnSpecs(input, true)];
}
