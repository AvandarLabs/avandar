import { propEq, propNotEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationCaptionsCoverage } from "./ObservationCaptionsCoverage/ObservationCaptionsCoverage";
import { ObservationCaptionSlots } from "./ObservationCaptionSlots/ObservationCaptionSlots";
import { ObservationFieldCheckValues } from "./ObservationFieldCheckValues/ObservationFieldCheckValues";
import type { Input } from "./EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Inputs for ObservationCaptions. */
type Props = { input: Input };

/** Point labels and area totals explicitly retain their different supports. */
export function ObservationCaptions({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const observed =
    input.cells.filter(propNotEq("value", null)).length *
    input.metric.cellAreaHa;
  const missing =
    input.cells.filter(propEq("value", null)).length * input.metric.cellAreaHa;
  const slotIds = [
    "copy.disclaimer",
    "decision.actorLabel",
    "decision.actionLabel",
    ...(input.fieldChecks.length
      ? ["copy.fieldCheck", "copy.pointSupport"]
      : []),
  ];
  return (
    <g>
      <ObservationCaptionSlots slotIds={slotIds} />
      <ObservationFieldCheckValues input={input} tokens={tokens} />
      <ObservationCaptionsCoverage
        input={input}
        observed={observed}
        missing={missing}
      />
    </g>
  );
}
