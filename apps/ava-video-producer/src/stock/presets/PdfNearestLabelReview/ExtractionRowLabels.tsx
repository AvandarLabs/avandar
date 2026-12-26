import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { getAssociationFromInput } from "./getAssociationFromInput";
import { unresolvedMessage } from "./PdfNearestLabelReview.controls";
import { ReviewLiteral } from "./ReviewLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number; container: TextFitContainer };

function _getLabelPath({
  input,
  chosenLabel,
}: Readonly<{
  input: Input;
  chosenLabel: ReturnType<typeof getAssociationFromInput>["chosenLabel"];
}>) {
  return chosenLabel
    ? ["labels", input.labels.indexOf(chosenLabel), "text"]
    : ["reviewedLabelId"];
}

function _getExtractionFits({
  input,
  chosenLabel,
  container,
}: Readonly<{
  input: Input;
  chosenLabel: ReturnType<typeof getAssociationFromInput>["chosenLabel"];
  container: TextFitContainer;
}>) {
  return {
    label: {
      slotId: "extraction.label",
      fieldPath: _getLabelPath({ input, chosenLabel }),
      container,
    },
    figure: {
      slotId: "extraction.figure",
      fieldPath: ["figure", "text"],
      container,
    },
    coordinates: {
      slotId: "extraction.coordinates",
      fieldPath: ["figure"],
      container,
    },
  };
}

/** Fits the exact figure and its label inside the result card. */
export function ExtractionRowLabels({
  input,
  x,
  container,
}: Readonly<Props>): ReactNode {
  const { chosenLabel } = getAssociationFromInput(input);
  const fits = _getExtractionFits({ input, chosenLabel, container });
  const labelText = chosenLabel?.text ?? unresolvedMessage.message;
  return (
    <>
      <LabelSlots
        fits={[fits.label]}
        labels={[[labelText, x + 12, 464, 336, 16, 2]]}
      />
      <ReviewLiteral
        fit={fits.figure}
        value={input.figure.text}
        x={x + 12}
        y={507}
      />
      <ReviewLiteral
        fit={fits.coordinates}
        value={`≈ ${input.figure.x.toPrecision(4)}, ${input.figure.y.toPrecision(4)}`}
        x={x + 12}
        y={532}
      />
    </>
  );
}
