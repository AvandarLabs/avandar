import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { ExtractionRowValues } from "./ExtractionRowValues";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { unresolvedMessage } from "./PdfNearestLabelReview.controls";
import { translateWrappedReviewSlot } from "./PdfNearestLabelReviewTextGeometry";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; accent: string };

/** The extracted row carries the unchanged token and its source position. */
export function ExtractionRow({
  input,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const association = getAssociationFromInput(input);
  const labelSlot = translateWrappedReviewSlot(
    useStockWrappedTextSlot("extraction.label"),
    x + 12,
  );
  const labelText = association.chosenLabel?.text ?? unresolvedMessage.message;
  return (
    <g>
      {" "}
      <StockRect
        data-extracted-row="true"
        data-original-x={input.figure.x}
        data-original-y={input.figure.y}
        x={x}
        y={440}
        width={360}
        height={105}
        fill="none"
        stroke={accent}
      />
      <LabelSlots
        labels={[[labelText, x + 12, 464, 336, 16, 2]]}
        slotContexts={[labelSlot]}
      />
      <ExtractionRowValues figure={input.figure} x={x} />
    </g>
  );
}
