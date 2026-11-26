import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "../SceneLabel";
import { AxisEndLabel } from "./AxisEndLabel";
import type { Input } from "../ContactWindowOverlap.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** One fixed axis owns all record and investigation-window bounds. */
export function PresenceAxis(_props: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SceneLabel slotId="investigationWindow.label" />
      <SceneLabel slotId="axis.unitLabel" />
      <SketchedShape
        shape={{ kind: "path", d: "M280 180 H910" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
      />
      <AxisEndLabel slotId="axis.start" />
      <AxisEndLabel slotId="axis.end" anchor="end" />
    </g>
  );
}
