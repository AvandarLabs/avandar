import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JOINT } from "../leakLayout.constants";
import { LEAK_CUES } from "../leakScheduleHelpers";
import type { ReactNode } from "react";

const RADIUS = 32;

/** Marks the joint as the place of the repair, whatever the test shows. */
export function JointRing({
  frame,
  accent,
}: Readonly<{ frame: number; accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <CueFadeIn frame={frame} {...LEAK_CUES.joint}>
      <SteadyShape
        shape={{ kind: "circle", cx: JOINT.x, cy: JOINT.y, r: RADIUS }}
        profile={sketch.shape}
        data-joint-repair="true"
        fill="none"
        stroke={accent}
        strokeWidth={useCappedStroke("default")}
      />
    </CueFadeIn>
  );
}
