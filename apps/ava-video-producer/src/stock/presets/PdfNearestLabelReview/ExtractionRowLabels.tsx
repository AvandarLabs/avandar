import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { unresolvedMessage } from "./PdfNearestLabelReview.controls";
import { ReviewLiteral } from "./ReviewLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; container: TextFitContainer };

function _getLabelPath(
  input: Input,
  chosenLabel: ReturnType<typeof getAssociationFromInput>["chosenLabel"],
) {
  return chosenLabel
    ? ["labels", input.labels.indexOf(chosenLabel), "text"]
    : ["reviewedLabelId"];
}

/** Fits the exact figure and its label inside the result card. */
export function ExtractionRowLabels({
  input,
  x,
  container,
}: Readonly<Props>): ReactNode {
  const association = getAssociationFromInput(input);
  const labelPath = _getLabelPath(input, association.chosenLabel);
  return (
    <>
      <LabelSlots
        fits={[{ slotId: "extraction.label", fieldPath: labelPath, container }]}
        labels={[
          [
            association.chosenLabel?.text ?? unresolvedMessage.message,
            x + 12,
            464,
            336,
            16,
            2,
          ],
        ]}
      />
      <ReviewLiteral
        fit={{
          slotId: "extraction.figure",
          fieldPath: ["figure", "text"],
          container,
        }}
        value={input.figure.text}
        x={x + 12}
        y={507}
      />
      <ReviewLiteral
        fit={{
          slotId: "extraction.coordinates",
          fieldPath: ["figure"],
          container,
        }}
        value={`≈ ${input.figure.x.toPrecision(4)}, ${input.figure.y.toPrecision(4)}`}
        x={x + 12}
        y={532}
      />
    </>
  );
}
