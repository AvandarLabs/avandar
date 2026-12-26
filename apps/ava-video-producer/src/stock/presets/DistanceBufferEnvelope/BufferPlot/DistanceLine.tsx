import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StagePoint } from "../bufferLayout.constants";
import type { ReactNode } from "react";

type Props = { from: StagePoint; to: StagePoint };

/** The straight distance from the origin to a location. */
export function DistanceLine({ from, to }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SteadyShape
      data-distance-line=""
      shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
      profile={sketch.shape}
      stroke={color.line}
      strokeDasharray={atomic.dash.short.join(" ")}
      strokeWidth={strokeWidth}
    />
  );
}
