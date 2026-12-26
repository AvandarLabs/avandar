import { Motion } from "../../../../motion";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

/** How far the wrench is turned to either side, in degrees. */
const TURN = 35;
/** The handle, and the open jaw around the joint. */
const WRENCH = "M-10 13 L-30 40 M11 -8 L2 -14 L-10 -10 L-14 2 L-8 12 L4 14";

/** The wrench, whose jaw is where the hand is. */
export function TighteningTool({
  hand,
  turn,
  accent,
}: Readonly<Pick<LeakScene, "hand" | "turn"> & { accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const angle = Motion.mix({ t: turn, from: -TURN, to: TURN });
  return (
    <g
      data-tightening-tool="true"
      transform={`translate(${hand.x} ${hand.y}) rotate(${angle})`}
    >
      <SteadyShape
        shape={{ kind: "path", d: WRENCH }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={2 * useCappedStroke("default")}
        strokeLinecap="round"
      />
    </g>
  );
}
