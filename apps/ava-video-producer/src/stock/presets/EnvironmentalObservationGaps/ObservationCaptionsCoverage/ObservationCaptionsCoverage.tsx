import { ObservationCoverageTotal } from "../ObservationCoverageTotal/ObservationCoverageTotal";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  observed: number;
  missing: number;
};

/** Renders the coverage with authored geometry. */
export function ObservationCaptionsCoverage({
  input,
  observed,
  missing,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showCoverageTotals ? (
        <g
          data-coverage="true"
          data-observed-area={observed}
          data-missing-area={missing}
        >
          <ObservationCoverageTotal role="observed" />
          <ObservationCoverageTotal role="missing" />
        </g>
      ) : undefined}
    </>
  );
}
