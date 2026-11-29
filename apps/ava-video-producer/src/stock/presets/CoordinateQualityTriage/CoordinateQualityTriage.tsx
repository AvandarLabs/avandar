import { TriageDrawing } from "./TriageDrawing";
import { TriageTextSlots } from "./TriageTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** Numeric and range triage retains the complete input denominator. */
export function CoordinateQualityTriage({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <TriageTextSlots input={input}>
      <TriageDrawing input={input} frame={frame} accent={accent} />
    </TriageTextSlots>
  );
}
