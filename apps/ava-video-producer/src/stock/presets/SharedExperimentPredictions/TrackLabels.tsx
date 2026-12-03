import { ExperimentCheckedLabel } from "./ExperimentCheckedLabel";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Track Labels for the authored scene. */
export function TrackLabels(_props: Readonly<Props>): ReactNode {
  return (
    <g data-track-labels="true">
      <ExperimentCheckedLabel slotId="labels.origin" />
      <ExperimentCheckedLabel slotId="track.range" />
    </g>
  );
}
