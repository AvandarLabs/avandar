import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  outcome: ReturnType<
    typeof makeCoordinateTriageFromInputAndFrame
  >["counts"][number];
  index: number;
  maximum: number;
};

/** Measures all possible arrived counts at the fixed outcome baseline. */
export function TriageOutcomeCount({
  outcome,
  index,
  maximum,
}: Readonly<Props>): ReactNode {
  const { text } = GraphicThemeHooks.useGraphicTokens();
  const { reason } = outcome;
  const envelopeTexts = Array.from({ length: maximum + 1 }, (_, count) => {
    return String(count);
  });
  return (
    <MeasuredSvgText
      role="body"
      fit={{
        slotId: `outcomes.${reason}.count`,
        fieldPath: ["rows"],
        envelopeTexts,
      }}
    >
      <text
        data-outcome-count={outcome.count}
        x={index ? 145 + (index - 1) * 135 : 370}
        y={index ? 422 : 132}
        fontSize={text.graphic.body.fontSize}
        fontWeight={text.graphic.body.fontWeight}
        fill={text.graphic.body.color}
        textAnchor="end"
      >
        {outcome.count}
      </text>
    </MeasuredSvgText>
  );
}
