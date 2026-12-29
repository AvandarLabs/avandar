import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WORK_SLAB_BRACKET_TOP_Y } from "./WorkSlabGeometry.constants";
import type { ReactNode } from "react";

/** The bracket around the slab, with room in it for the open gutters. */
export function WorkSlabBracket(): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-bracket>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M66 222 V${WORK_SLAB_BRACKET_TOP_Y} H614 V222 M66 508 V524 H614 V508`,
        }}
        profile={sketch.shape}
        stroke={color.line}
      />
    </g>
  );
}
