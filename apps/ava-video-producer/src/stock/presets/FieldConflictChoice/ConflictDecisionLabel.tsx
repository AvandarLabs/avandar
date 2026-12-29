import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { ConflictCandidateLabel } from "./ConflictCandidateLabel";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof ConflictCandidateLabel> & {
  /** Undefined when the decision says nothing about this value. */
  opacity: number | undefined;
};

/** What a decision makes of a value. It is measured before it is visible. */
export function ConflictDecisionLabel({
  opacity,
  ...label
}: Readonly<Props>): ReactNode {
  const isMeasuring = useTextFitCollector() !== undefined;
  return opacity !== undefined && (opacity > 0 || isMeasuring) ? (
    <g opacity={opacity}>
      <ConflictCandidateLabel {...label} />
    </g>
  ) : undefined;
}
