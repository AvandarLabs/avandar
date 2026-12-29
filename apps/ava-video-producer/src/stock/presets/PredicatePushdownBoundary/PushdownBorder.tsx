import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_BORDER } from "./pushdownPlaces.constants";
import { usePushdownStyle } from "./usePushdownStyle";
import type { ReactNode } from "react";

/** The one line between the source and the query. */
export function PushdownBorder({
  bottom,
}: Readonly<{ bottom: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { x, top } = PUSHDOWN_BORDER;
  return (
    <g data-boundary="true">
      <SteadyShape
        shape={{ kind: "line", x1: x, y1: top, x2: x, y2: bottom }}
        profile={sketch.shape}
        stroke={color.line}
        {...usePushdownStyle().border}
      />
    </g>
  );
}
