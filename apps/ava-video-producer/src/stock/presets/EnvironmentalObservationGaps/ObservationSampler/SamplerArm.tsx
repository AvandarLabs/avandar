import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SamplerPose } from "./useSamplerPose";
import type { ReactNode } from "react";

/** The heaviest line for an arm this small. */
const HEAVIEST_ARM = 1.5;

/** The arm that holds the tool, from the shoulder to the tip of the tool. */
export function SamplerArm({
  pose: { body, hand, tip, scale },
}: Readonly<{ pose: SamplerPose }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST_ARM);
  const profile = { ...sketch.shape, roughness: 0 };
  return (
    <>
      <SteadyShape
        {...{ profile, strokeWidth }}
        shape={{
          kind: "path",
          d: `M${body.x} ${body.y} L${hand.x} ${hand.y}`,
        }}
        stroke={color.highlight}
        strokeLinecap="round"
      />
      <SteadyShape
        {...{ profile, strokeWidth }}
        shape={{ kind: "path", d: `M${hand.x} ${hand.y} H${tip.x}` }}
        stroke={color.text}
      />
      <circle
        data-sampling-hand
        cx={tip.x}
        cy={tip.y}
        r={scale}
        fill={color.text}
      />
    </>
  );
}
