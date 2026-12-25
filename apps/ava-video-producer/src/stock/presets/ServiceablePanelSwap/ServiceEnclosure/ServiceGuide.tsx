import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_PART } from "../getServiceLayoutFromInput";
import type { ServiceScene } from "../getServiceSceneFromFrame";
import type { ReactNode } from "react";

type Props = Pick<ServiceScene, "layout" | "original" | "replacement">;

/** The way below the case, from the latch down to a part's lower edge. */
const WAY = { top: 400, bottom: SERVICE_PART.floorY + SERVICE_PART.height };
/** From a part to the end of the line below it. */
const CLEARANCE = 8;

/**
 * The dashed way of the parts below the case. It starts under a part that is
 * on it, so that it never shows through the part's name.
 */
export function ServiceGuide({
  layout: { slotX },
  original,
  replacement,
}: Readonly<Props>): ReactNode {
  const { color, dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const x = slotX + SERVICE_PART.width / 2;
  const top = [original, replacement]
    .filter((part) => {
      return (
        part.x - CLEARANCE < x && part.x + SERVICE_PART.width + CLEARANCE > x
      );
    })
    .reduce((lowest, part) => {
      return Math.max(lowest, part.y + SERVICE_PART.height + CLEARANCE);
    }, WAY.top);
  return top >= WAY.bottom ? null : (
    <g data-connector-guide="true">
      <SteadyShape
        shape={{ kind: "line", x1: x, x2: x, y1: top, y2: WAY.bottom }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.guide.join(" ")}
      />
    </g>
  );
}
