import { getAssociationFromInput } from "../getAssociationFromInput";
import { unresolvedMessage } from "../PdfNearestLabelReview.controls";
import { useNameType } from "../useNameType";
import { PanelLabel } from "./PanelLabel";
import { getRowCenter, VALUES } from "./panelRows.constants";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** Whom a person chose, or that nobody has yet. */
export function ReviewedName({ input }: Readonly<{ input: Input }>): ReactNode {
  const { chosenLabel } = getAssociationFromInput(input);
  const { fontSize } = useNameType(input);
  return (
    <PanelLabel
      {...{ ...VALUES, fontSize }}
      text={chosenLabel?.text ?? unresolvedMessage.message}
      center={getRowCenter(0)}
      fit={{
        slotId: "extraction.label",
        fieldPath: chosenLabel
          ? ["labels", input.labels.indexOf(chosenLabel), "text"]
          : ["reviewedLabelId"],
      }}
    />
  );
}
