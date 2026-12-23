import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEdgeKey } from "./useTraversalLayout";
import type { TraversalHop } from "./getTraversalScheduleFromRoute";
import type { TraversalLayout } from "./useTraversalLayout";
import type { ReactNode } from "react";

type Props = Readonly<{
  accent: string;
  layout: TraversalLayout;
  /** The hops whose trail has reached its target's perimeter. */
  dockedHops: readonly TraversalHop[];
}>;

/**
 * The direction of every traveled hop: a solid accent arrowhead that lands
 * on the target's perimeter with the dock and stays through the hold. All
 * of them paint after the whole trail, so no later hop covers one.
 */
export function TraversalRouteArrowheads({
  accent,
  layout,
  dockedHops,
}: Props): ReactNode {
  const route = GraphicThemeHooks.useGraphicProps({ name: "Route", props: {} });
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      {dockedHops.map((hop) => {
        const head = layout.edges.get(getEdgeKey(hop))?.accentHead;
        return head ? (
          <g key={hop.hopIndex} data-route-arrowhead={hop.hopIndex}>
            <SketchedShape
              shape={{ kind: "path", d: `${head.path} Z` }}
              profile={sketch.shape}
              fill={accent}
              stroke={accent}
              strokeWidth={scales.stroke(route.strokeWidth)}
              strokeLinejoin="round"
            />
          </g>
        ) : null;
      })}
    </>
  );
}
