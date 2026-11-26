import { CaseHistogramBin } from "./CaseHistogramBin/CaseHistogramBin";
import { HistogramLabels } from "./HistogramLabels/HistogramLabels";
import { HistogramSegments } from "./HistogramSegments/HistogramSegments";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/**
 * The complete ordered histogram retains a distinct unknown-time compartment.
 */
export function CaseHistogram({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {Array.from({ length: input.timeBins.length + 1 }, (_, index) => {
        const binKey =
          index < input.timeBins.length ? input.timeBins[index].id : "unknown";
        return (
          <CaseHistogramBin
            key={binKey}
            index={index}
            isUnknown={index === input.timeBins.length}
          />
        );
      })}
      <HistogramSegments input={input} frame={frame} accent={accent} />
      <HistogramLabels input={input} />
    </g>
  );
}
