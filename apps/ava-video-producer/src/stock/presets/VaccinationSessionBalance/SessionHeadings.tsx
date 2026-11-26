import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

/** Destination captions identify the three simultaneous accounting regions. */
export function SessionHeadings(): ReactNode {
  return (
    <g>
      <SceneLabel slotId="sceneLabel" />
      <SceneLabel slotId="copy.opening" />
      <SceneLabel slotId="copy.administered" />
      <SceneLabel slotId="copy.remaining" />
      <SceneLabel slotId="copy.discarded" />
    </g>
  );
}
