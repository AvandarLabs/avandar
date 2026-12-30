import { RodHolder } from "./RodHolder";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { CoordinationPose } from "../coordinationMotion/coordinationPose.types";
import type { ReactNode } from "react";

type Props = { pose: CoordinationPose; look: CoordinationLook };

/**
 * The community representative, who points out a request, and the handler, who
 * moves the marker for it. Both stay at the near edge of the table.
 */
export function CoordinationPeople({ pose, look }: Readonly<Props>): ReactNode {
  return (
    <g>
      <RodHolder
        part="community"
        role="facilitator"
        pose={pose.representative}
        color={look.representative}
        lines={look.lines}
      />
      <RodHolder
        part="team"
        role="worker"
        pose={pose.handler}
        color={look.handler}
        lines={look.lines}
      />
    </g>
  );
}
