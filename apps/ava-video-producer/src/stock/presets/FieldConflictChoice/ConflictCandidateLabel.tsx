import { OneLineLabel } from "./OneLineLabel";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { text: string; x: number; y: number; fit: TextFitHint };

const LABEL_SIZE = 12;

/** Draws one heading in the candidate's authored text lane. */
export function ConflictCandidateLabel(props: Readonly<Props>): ReactNode {
  return <OneLineLabel {...props} width={392} fontSize={LABEL_SIZE} />;
}
