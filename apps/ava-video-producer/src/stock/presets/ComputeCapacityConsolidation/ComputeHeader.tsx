import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { ReactNode } from "react";

type Props = { frame: number };
/** Authored operator cue precedes the supplied placement. */
export function ComputeHeader({ frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      <SceneLabel slotId="windowLabel" />
      <SceneLabel slotId={frame < 108 ? "copy.before" : "copy.after"} />
      <SceneLabel slotId="decision.actorLabel" />
      <g opacity={motion.reveal(frame, 24)}>
        <SceneLabel slotId="decision.actionLabel" />
      </g>
    </g>
  );
}
