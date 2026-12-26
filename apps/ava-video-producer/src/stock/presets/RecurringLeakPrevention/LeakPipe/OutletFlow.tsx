import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWaterPath } from "./getWaterPath";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

/** The dashes of the water, and how far they run in one frame. */
const DASH = { on: 12, off: 12, speed: 2 };
/** The widest the water can be between the walls of the pipe. */
const WIDEST = 10;

/** Water running through the pipe and out of its outlet. */
export function OutletFlow({
  water,
  frame,
}: Readonly<Pick<LeakScene, "water"> & { frame: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(2 * useCappedStroke("emphasis"), WIDEST);
  const path = getWaterPath(water);
  const run = (frame * DASH.speed) % (DASH.on + DASH.off);
  return path ? (
    <g data-outlet-flow="true">
      <SteadyShape
        shape={{ kind: "path", d: path.d }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={strokeWidth}
        strokeDasharray={`${DASH.on} ${DASH.off}`}
        strokeDashoffset={path.start - run}
      />
    </g>
  ) : undefined;
}
