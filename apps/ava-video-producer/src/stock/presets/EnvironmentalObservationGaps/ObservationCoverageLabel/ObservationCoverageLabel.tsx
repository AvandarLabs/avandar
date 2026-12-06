import { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

/** Selects the authored caption for one coverage total. */
export type ObservationCoverageRole = "observed" | "missing";

type Props = {
  copy: Input["copy"];
  index: number;
  role: ObservationCoverageRole;
};

/** Paints the authored observed or missing area caption for its total. */
export function ObservationCoverageLabel({
  copy,
  index,
  role,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      fit={{ slotId: `copy.${role}`, fieldPath: ["copy", role] }}
      text={copy[role]}
      x={32 + index * 466}
      y={546}
      width={428}
      fontSize={12}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
    />
  );
}
