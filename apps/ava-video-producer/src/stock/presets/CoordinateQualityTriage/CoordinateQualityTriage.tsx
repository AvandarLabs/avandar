import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { CoordinateRows } from "./CoordinateRows";
import { TriagePlane } from "./TriagePlane";
import { TriageTextSlots } from "./TriageTextSlots";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import { TriageTokens } from "./TriageTokens/TriageTokens";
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
function TriageDrawing({
  input,
  frame,
  accent,
}: Readonly<Omit<Props, "id">>): ReactNode {
  const slots = useTriageTextSlots();
  return (
    <g>
      <GeospatialLabels
        slots={slots}
        ids={["copy.context", "copy.before", "copy.after"]}
      />
      <TriagePlane input={input} frame={frame} />
      <CoordinateRows input={input} frame={frame} />
      <TriageTokens input={input} frame={frame} accent={accent} />
    </g>
  );
}
