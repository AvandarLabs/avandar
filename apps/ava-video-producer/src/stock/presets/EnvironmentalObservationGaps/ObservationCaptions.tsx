import { propEq, propNotEq, isDefined } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationCaptionsCoverage } from "./ObservationCaptionsCoverage/ObservationCaptionsCoverage";
import { ObservationCaptionSlots } from "./ObservationCaptionSlots/ObservationCaptionSlots";
import { ObservationFieldCheckValues } from "./ObservationFieldCheckValues/ObservationFieldCheckValues";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Inputs for ObservationCaptions. */
type Props = { input: Input };

function _getCaption(
  fieldPath: readonly [string, string],
  text: string,
  x: number,
  y: number,
  width: number,
  maxLines: number,
) {
  return {
    text,
    x,
    y,
    width,
    maxLines,
    fit: { fieldPath, slotId: fieldPath.join(".") },
  };
}

function _getCaptionSpecs(input: Input) {
  const compare = input.fieldChecks.length > 0;
  return [
    _getCaption(["copy", "disclaimer"], input.copy.disclaimer, 32, 252, 190, 6),
    _getCaption(
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      270,
      426,
      310,
      3,
    ),
    _getCaption(
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      600,
      426,
      328,
      3,
    ),
    compare
      ? _getCaption(
          ["copy", "fieldCheck"],
          input.copy.fieldCheck,
          32,
          347,
          190,
          4,
        )
      : undefined,
    compare
      ? _getCaption(
          ["copy", "pointSupport"],
          input.copy.pointSupport,
          32,
          409,
          190,
          4,
        )
      : undefined,
  ].filter(isDefined);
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
