import { CoordinationCheckedLabel } from "./CoordinationCheckedLabel";
import { CoordinationContextLabels } from "./CoordinationContextLabels/CoordinationContextLabels";
import { CoordinationLabelsPlacesLayer } from "./CoordinationLabelsPlacesLayer/CoordinationLabelsPlacesLayer";
import { CoordinationLabelsTeamsLayer } from "./CoordinationLabelsTeamsLayer/CoordinationLabelsTeamsLayer";
import { CoordinationOpenRequests } from "./CoordinationOpenRequests/CoordinationOpenRequests";
import type { Input } from "./CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Keyed request and assignment rails retain complete authored labels. */
export function CoordinationLabels({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <CoordinationCheckedLabel
        slotId={frame >= 108 ? "planLabels.agreed" : "planLabels.initial"}
      />
      <CoordinationLabelsPlacesLayer
        input={input}
        frame={frame}
        accent={accent}
      />
      <CoordinationLabelsTeamsLayer
        input={input}
        frame={frame}
        accent={accent}
      />
      {input.showUnassignedRequests && frame >= 108 ? (
        <CoordinationOpenRequests input={input} accent={accent} />
      ) : undefined}
      <CoordinationContextLabels />
    </g>
  );
}
