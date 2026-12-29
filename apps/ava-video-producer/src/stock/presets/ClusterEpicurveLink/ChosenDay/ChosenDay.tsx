import { CLUSTER_CUES } from "../clusterCues.constants";
import { ChosenColumn } from "./ChosenColumn";
import { DayKey } from "./DayKey";
import { DayRing } from "./DayRing";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { ClusterScene } from "../clusterScene/makeClusterSceneFromInput";
import type { ReactNode } from "react";
import { propEq } from "@avandar/utils";

type Props = { input: Input; scene: ClusterScene; frame: number };

/**
 * The cases of the chosen day: outlined in the chart and ringed on the map,
 * whether they are investigated or not. Nothing when no day was chosen.
 */
export function ChosenDay({
  input: { cases, timeBins, focusedBinId },
  scene: { chart, pins },
  frame,
}: Readonly<Props>): ReactNode {
  // An empty ID names a day. Only null says that none was chosen.
  if (focusedBinId === null || frame < CLUSTER_CUES.day) {
    return null;
  }
  const index = timeBins.findIndex(propEq("id", focusedBinId));
  return (
    <g>
      <ChosenColumn chart={chart} index={index} />
      <DayKey name={timeBins[index].label} index={index} />
      {cases.map(({ id, onsetBinId }, caseIndex) => {
        return onsetBinId === focusedBinId ? (
          <g key={id} data-focused-case={id} data-is-focused="true">
            <DayRing {...pins[caseIndex].pin} />
          </g>
        ) : undefined;
      })}
    </g>
  );
}
