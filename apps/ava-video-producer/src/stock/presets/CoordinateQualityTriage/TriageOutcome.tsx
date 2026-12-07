import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TriageOutcomeCount } from "./TriageOutcomeCount";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  outcome: ReturnType<
    typeof makeCoordinateTriageFromInputAndFrame
  >["counts"][number];
  index: number;
  maximum: number;
  labels: Input["labels"];
};
/** A tray owns its reason caption, key space and reconciled count. */
export function TriageOutcome({
  outcome,
  index,
  labels,
  maximum,
}: Readonly<Props>): ReactNode {
  const { color, stroke, corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { reason } = outcome;
  return (
    <g>
      {index ? (
        <StockRect
          data-tray-body={outcome.reason}
          x={40 + (index - 1) * 135}
          y={425}
          width={120}
          height={68}
          rx={shapes.corner(corner.cell)}
          fill="none"
          stroke={color.line}
          strokeWidth={shapes.stroke(stroke.hairline)}
        />
      ) : undefined}
      <TriageOutcomeCount {...{ outcome, index, maximum }} />
      {index ? (
        <LabelSlots
          fits={[{ slotId: `labels.${reason}`, fieldPath: ["labels", reason] }]}
          labels={[
            [labels[outcome.reason], 40 + (index - 1) * 135, 516, 120, 12, 6],
          ]}
        />
      ) : undefined}
    </g>
  );
}
