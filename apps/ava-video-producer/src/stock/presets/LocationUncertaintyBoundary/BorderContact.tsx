import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMapPointFromPosition } from "./mapPlaces";
import { useMapInk } from "./useMapInk";
import type { getContactsFromDisk } from "./getContactsFromDisk";
import type { ReactNode } from "react";

/** The dot for a border that is only touched, and the shortest stretch. */
const DOT_RADIUS = 4;

/** A part of a border that the circle covers or touches, lit up. */
export function BorderContact({
  from,
  to,
}: Readonly<ReturnType<typeof getContactsFromDisk>[number]>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const ink = useMapInk();
  const [x1, y1] = getMapPointFromPosition(from);
  const [x2, y2] = getMapPointFromPosition(to);
  return Math.hypot(x2 - x1, y2 - y1) < 2 * DOT_RADIUS ? (
    <circle
      data-contact="point"
      cx={(x1 + x2) / 2}
      cy={(y1 + y2) / 2}
      r={DOT_RADIUS}
      fill={ink}
    />
  ) : (
    <g data-contact="line">
      <SteadyShape
        shape={{ kind: "line", x1, y1, x2, y2 }}
        profile={sketch.shape}
        stroke={ink}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
