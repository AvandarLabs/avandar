import { propEq } from "@avandar/utils";
import { SpineContribution } from "../SpineContribution";
import { SpineGroupEntityId } from "./SpineGroupEntityId";
import type { Input } from "../EntitySpineAssembly.schema";
import type { getSpineContributionFromFrame } from "../getSpineContributionFromFrame";
import type { ReactNode } from "react";

type Props = {
  observation: Input["observations"][number];
  isFirst: boolean;
  frame: number;
  groupStart: ReturnType<typeof getSpineContributionFromFrame>["groupStart"];
  input: Input;
  index: number;
  accent: string;
};

/** Renders the outline with authored geometry. */
export function SpineObservationContribution({
  observation,
  isFirst,
  frame,
  groupStart,
  input,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const entityIndex = input.entities.findIndex(
    propEq("id", observation.entityId),
  );
  return (
    <g key={observation.id}>
      {isFirst && frame >= 82 && frame < 106 ? (
        <SpineGroupEntityId
          entityIndex={entityIndex}
          entityId={observation.entityId}
          y={groupStart + 14}
        />
      ) : null}
      {frame < 105 ? (
        <SpineContribution
          input={input}
          observation={observation}
          index={index}
          frame={frame}
          accent={accent}
        />
      ) : null}
    </g>
  );
}
