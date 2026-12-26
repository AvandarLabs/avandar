import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOUNDARY_CUES } from "./boundaryCues.constants";
import { RAIL } from "./boundaryLayout.constants";
import type { ReactNode } from "react";

type Props = { frame: number; accent: string };

/** The line that a request keeps to while it is outside the plan. */
export function RequestRail({ frame, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <CueFadeIn
      frame={frame}
      cue={BOUNDARY_CUES.plan}
      last={BOUNDARY_CUES.planned}
      step="reveal"
      data-request-rail="true"
    >
      <SteadyShape
        shape={{ kind: "path", d: `M${RAIL.x} ${RAIL.y} H${RAIL.right}` }}
        profile={sketch.shape}
        stroke={useQuietLineColor({ accent, on: "ground" })}
        strokeWidth={useCappedStroke("hairline")}
      />
    </CueFadeIn>
  );
}
