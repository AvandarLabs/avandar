import { StockLabel } from "../../primitives/StockLabel";
import { COORDINATION_HEADING_SIZE } from "./CommunityCoordinationTable.constants";
import { CoordinationContextLabels } from "./CoordinationContextLabels/CoordinationContextLabels";
import { CoordinationLabelsPlacesLayer } from "./CoordinationLabelsPlacesLayer/CoordinationLabelsPlacesLayer";
import { CoordinationLabelsTeamsLayer } from "./CoordinationLabelsTeamsLayer/CoordinationLabelsTeamsLayer";
import { CoordinationOpenRequests } from "./CoordinationOpenRequests/CoordinationOpenRequests";
import { getCoordinationLabelFit } from "./coordinationTextFitHelpers";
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
      <StockLabel
        text={frame >= 108 ? input.planLabels.agreed : input.planLabels.initial}
        x={50}
        y={60}
        width={860}
        fontSize={COORDINATION_HEADING_SIZE}
        maxLines={2}
        fit={getCoordinationLabelFit({
          slotId: frame >= 108 ? "planLabels.agreed" : "planLabels.initial",
          fieldPath: ["planLabels", frame >= 108 ? "agreed" : "initial"],
        })}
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
      <CoordinationContextLabels input={input} />
    </g>
  );
}
