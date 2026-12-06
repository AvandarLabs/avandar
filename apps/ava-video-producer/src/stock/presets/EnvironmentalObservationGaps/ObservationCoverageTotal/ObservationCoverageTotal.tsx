import { FitText } from "../../../primitives/FitText/FitText";
import { ObservationCoverageLabel } from "../ObservationCoverageLabel/ObservationCoverageLabel";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ObservationCoverageRole } from "../ObservationCoverageLabel/ObservationCoverageLabel";
import type { ReactNode } from "react";

type Props = {
  role: ObservationCoverageRole;
  index: number;
  value: number;
  input: Input;
};

/** Paints one coverage total and its unit for ObservationCaptionsCoverage. */
export function ObservationCoverageTotal({
  role,
  index,
  value,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g key={role}>
      <ObservationCoverageLabel copy={input.copy} index={index} role={role} />
      <FitText
        fit={{
          slotId: `coverage.${role}`,
          fieldPath: ["metric", "cellAreaHa"],
        }}
        text={String(value)}
        x={32 + index * 466}
        y={594}
        width={290}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        fit={{
          slotId: `coverage.${role}Unit`,
          fieldPath: ["copy", "areaUnit"],
        }}
        text={input.copy.areaUnit}
        x={340 + index * 466}
        y={594}
        width={120}
        fontSize={12}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
