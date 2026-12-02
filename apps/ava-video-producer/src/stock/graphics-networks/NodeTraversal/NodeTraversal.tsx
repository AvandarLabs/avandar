import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { getNodeTraversalSingleLineSlot } from "../../presets/NodeTraversal/getNodeTraversalSingleLineSlot";
import { getNodeTraversalTextSlots } from "../../presets/NodeTraversal/getNodeTraversalTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ROUTE_CUE,
  ROUTE_DRAW_FRAMES,
  ROUTE_SETTLED_AT,
} from "./NodeTraversal.constants";
import { TraversalEdges } from "./TraversalEdges";
import { TraversalNodes } from "./TraversalNodes";
import { TraversalRoute } from "./TraversalRoute";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { Props } from "./NodeTraversal.types";
import type { ReactNode } from "react";

/** Renders NodeTraversal within the authored stock graphics. */
export function NodeTraversal({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const textSlots = useTextSlots(input);
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { nodes, edges, route } = input;
  const progress =
    motion.ramp(
      frame,
      ROUTE_CUE,
      Math.min(motion.scale(ROUTE_DRAW_FRAMES), ROUTE_SETTLED_AT - ROUTE_CUE),
      motion.travel.easing,
    ) *
    (route.length - 1);
  const drawing = {
    input,
    frame,
    accent,
    color,
    motion,
    nodes,
    edges,
    route,
    progress,
    textSlots,
  };
  return (
    <g>
      <Eyebrow
        fit={getFitFromSlot(getNodeTraversalSingleLineSlot(
          textSlots,
          "header.directedTraversal",
        ))}
      >
        {textSlots[0].text}
      </Eyebrow>
      <TraversalEdges {...drawing} />
      <TraversalRoute {...drawing} />
      <TraversalNodes {...drawing} />
    </g>
  );
}

function useTextSlots(input: NodeTraversalInput) {
  const resolved = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  const textSlots = getNodeTraversalTextSlots({
    input: input,
    theme: { ...resolved, semantic },
    canvas: { width: 960, height: 600 },
  });
  return textSlots;
}
