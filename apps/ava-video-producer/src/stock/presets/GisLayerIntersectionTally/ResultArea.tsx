import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LAYER_CUES } from "./layerCues.constants";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  /** The prefix of the clips, the mask and the hatch. */
  identity: string;
  first: string;
  second: string;
  accent: string;
  frame: number;
  operation: Input["operation"];
  /** What lies on the hatch and under its edge. */
  children: ReactNode;
};

/**
 * The area that the rule picks: what both layers cover, or what only the
 * first one covers. Clips cut it out, so it may have any shape.
 */
export function ResultArea({
  identity,
  first,
  second,
  accent,
  frame,
  operation,
  children,
}: Readonly<Props>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isIntersection = operation === "intersection";
  return (
    <CueFadeIn
      data-result-geometry={operation}
      clipPath={`url(#${identity}-a)`}
      frame={frame}
      cue={LAYER_CUES.hatch}
      last={LAYER_CUES.hatchWhole}
      step="reveal"
    >
      <g
        clipPath={isIntersection ? `url(#${identity}-b)` : undefined}
        mask={isIntersection ? undefined : `url(#${identity}-outside)`}
      >
        <path d={first} fill={`url(#${identity}-hatch)`} />
        {children}
        <g
          data-result-boundary={operation}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(stroke.heavy)}
        >
          <path d={first} />
          <path d={second} />
        </g>
      </g>
    </CueFadeIn>
  );
}
