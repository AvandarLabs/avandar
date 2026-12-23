import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { ratioMessage } from "./PdfNearestLabelReview.controls";
import { ReviewLiteral } from "./ReviewLiteral";
import type { ReactNode } from "react";

type Props = { ratio: number };

/** Paints the optional measured distance ratio and its caption. */
export function AssociationRatio({ ratio }: Readonly<Props>): ReactNode {
  return (
    <g data-ratio-value="true">
      <LabelSlots
        fits={[
          {
            slotId: "status.ratioLabel",
            fieldPath: ["showDistanceValues"],
          },
        ]}
        labels={[[ratioMessage.message, 60, 510, 400, 14, 2]]}
      />
      <ReviewLiteral
        fit={{ slotId: "status.ratio", fieldPath: ["labels"] }}
        value={`≈ ${ratio.toPrecision(3)}`}
        x={60}
        y={552}
      />
    </g>
  );
}
