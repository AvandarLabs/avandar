import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SERVICE_CASE,
  SERVICE_PART,
  type ServiceLayout,
} from "../getServiceLayoutFromInput";
import type { Input } from "../ServiceablePanelSwap.schema";
import type { ReactNode } from "react";

type Props = { enclosure: Input["enclosure"]; layout: ServiceLayout };

/** The cabinet's corner, before the theme's corner style. */
const CABINET_CORNER = 2;
/** The roundest corner that leaves the first and last slot their opening. */
const ROUNDEST = SERVICE_CASE.padding - SERVICE_CASE.gap;
/** Where the handles of a curve stand to draw a quarter circle. */
const QUARTER = 0.5523;

/** The outline from the right end of the opening around to its left end. */
function _getWallPath({
  left,
  right,
  slotX,
  corner,
}: Readonly<{
  left: number;
  right: number;
  slotX: number;
  corner: number;
}>): string {
  const { top, bottom, gap } = SERVICE_CASE;
  const near = corner * (1 - QUARTER);
  return [
    `M${slotX + SERVICE_PART.width + gap} ${bottom} H${right - corner}`,
    `C${right - near} ${bottom} ${right} ${bottom - near} ${right} ${bottom - corner}`,
    `V${top + corner}`,
    `C${right} ${top + near} ${right - near} ${top} ${right - corner} ${top}`,
    `H${left + corner}`,
    `C${left + near} ${top} ${left} ${top + near} ${left} ${top + corner}`,
    `V${bottom - corner}`,
    `C${left} ${bottom - near} ${left + near} ${bottom} ${left + corner} ${bottom}`,
    `H${slotX - gap}`,
  ].join(" ");
}

/** The case around the parts, open below the slot of the replaced one. */
export function ServiceCase({
  enclosure,
  layout: { slots, slotX },
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("emphasis");
  const { top, bottom, padding } = SERVICE_CASE;
  const left = slots[0] - padding;
  const right = slots[slots.length - 1] + SERVICE_PART.width + padding;
  const radius = Math.min(
    ROUNDEST,
    scales.corner(enclosure === "console" ? corner.panel : CABINET_CORNER),
  );
  return (
    <g>
      <rect
        data-enclosure={enclosure}
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        rx={radius}
        fill={color.elevated}
      />
      <g data-case-wall="true">
        <SteadyShape
          shape={{
            kind: "path",
            d: _getWallPath({ left, right, slotX, corner: radius }),
          }}
          profile={sketch.box}
          stroke={color.line}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
