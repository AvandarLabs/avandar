import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

/** Storage labels remain above both possible overflow routes. */
export function BasinCaption(): ReactNode {
  return (
    <g>
      <SceneLabel slotId="copy.capacity" />
      <SceneLabel slotId="detentionCapacityM3" />
    </g>
  );
}
