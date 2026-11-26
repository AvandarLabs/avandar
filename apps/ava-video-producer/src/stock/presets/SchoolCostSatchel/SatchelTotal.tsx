import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SatchelCheckedLabel } from "./SatchelCheckedLabel";
import type { ReactNode } from "react";

type Props = { frame: number; accent: string };
/** Draws the scene's SatchelTotal group with fixed authored geometry. */
export function SatchelTotal({ frame, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      <g opacity={motion.reveal(frame, 108)}>
        <g data-total-bracket="true">
          <SketchedShape
            shape={{ kind: "path", d: "M333 487 V497 H915 V487 M624 497 V510" }}
            profile={tokens.sketch.shape}
            fill="none"
            stroke={accent}
          />
        </g>
        <SatchelCheckedLabel slotId="sceneLabels.total" />
        <SatchelCheckedLabel slotId="total" />
      </g>
    </>
  );
}
