import { propEq, propNotEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationCaptionsCoverage } from "./ObservationCaptionsCoverage/ObservationCaptionsCoverage";
import { ObservationCaptionSlots } from "./ObservationCaptionSlots/ObservationCaptionSlots";
import { ObservationFieldCheckValues } from "./ObservationFieldCheckValues/ObservationFieldCheckValues";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Inputs for ObservationCaptions. */
type Props = { input: Input };

type GetCaptionOptions = {
  fieldPath: readonly [string, string];
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
};

function _getCaption({
  fieldPath,
  text,
  x,
  y,
  width,
  maxLines,
}: Readonly<GetCaptionOptions>) {
  return {
    text,
    x,
    y,
    width,
    maxLines,
    fit: { fieldPath, slotId: fieldPath.join(".") },
  };
}

function _getCompareCaptionSpecs(input: Input) {
  if (input.fieldChecks.length === 0) {
    return [];
  }
  return [
    _getCaption({
      fieldPath: ["copy", "fieldCheck"],
      text: input.copy.fieldCheck,
      x: 32,
      y: 347,
      width: 190,
      maxLines: 4,
    }),
    _getCaption({
      fieldPath: ["copy", "pointSupport"],
      text: input.copy.pointSupport,
      x: 32,
      y: 409,
      width: 190,
      maxLines: 4,
    }),
  ];
}

function _getCaptionSpecs(input: Input) {
  return [
    _getCaption({
      fieldPath: ["copy", "disclaimer"],
      text: input.copy.disclaimer,
      x: 32,
      y: 252,
      width: 190,
      maxLines: 6,
    }),
    _getCaption({
      fieldPath: ["decision", "actorLabel"],
      text: input.decision.actorLabel,
      x: 270,
      y: 426,
      width: 310,
      maxLines: 3,
    }),
    _getCaption({
      fieldPath: ["decision", "actionLabel"],
      text: input.decision.actionLabel,
      x: 600,
      y: 426,
      width: 328,
      maxLines: 3,
    }),
    ..._getCompareCaptionSpecs(input),
  ];
}

/** Point labels and area totals explicitly retain their different supports. */
export function ObservationCaptions({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const observed =
    input.cells.filter(propNotEq("value", null)).length *
    input.metric.cellAreaHa;
  const missing =
    input.cells.filter(propEq("value", null)).length * input.metric.cellAreaHa;
  const labels = _getCaptionSpecs(input);
  return (
    <g>
      <ObservationCaptionSlots labels={labels} />
      <ObservationFieldCheckValues input={input} tokens={tokens} />
      <ObservationCaptionsCoverage {...{ input, observed, missing }} />
    </g>
  );
}
