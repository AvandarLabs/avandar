import { getCaseLinksFromInput } from "../clusterScene/getCaseLinksFromInput";
import { getChartFromInput } from "../clusterScene/getChartFromInput";
import { useCaseLight } from "../useCaseLight";
import { HistogramCase } from "./HistogramCase";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** One numbered block for every case, also for those without a known day. */
export function HistogramSegments({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { units } = getChartFromInput(input);
  const links = getCaseLinksFromInput(input);
  const getLight = useCaseLight({ links, frame });
  return (
    <g>
      {input.cases.map(({ id, onsetBinId }, index) => {
        return (
          <HistogramCase
            key={id}
            {...{ id, index, onsetBinId, accent }}
            unit={units[index]}
            light={getLight(id)}
          />
        );
      })}
    </g>
  );
}
