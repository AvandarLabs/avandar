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
          {(
            [
              { role: "observed", value: observed },
              { role: "missing", value: missing },
            ] as const
          ).map(({ role, value }, index) => {
            return (
              <ObservationCoverageTotal
                key={role}
                {...{ role, index, value, input }}
              />
            );
          })}
        </g>
      ) : undefined}
    </>
  );
}
