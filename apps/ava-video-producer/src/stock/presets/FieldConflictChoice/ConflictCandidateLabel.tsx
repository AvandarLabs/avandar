import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { text: string; x: number; y: number; fit: TextFitHint };

/** Draws one heading in the candidate's authored text lane. */
export function ConflictCandidateLabel(props: Readonly<Props>): ReactNode {
  return (
    <FitText
      {...props}
      width={392}
      fontSize={12}
      maxLines={1}
      breakLongWords
      normalizeWhitespace
    />
  );
}
