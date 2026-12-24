import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_BADGE_RADIUS } from "../MapClusterUnfold.constants";
import { LocationBadgeValue } from "./LocationBadgeValue";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof LocationBadgeValue>, "shouldPaint"> & {
  accent: string;
};

/** Draws a visible count ring and its value for `LocationCounts`. */
export function LocationBadge({
  accent,
  ...valueProps
}: Readonly<Props>): ReactNode {
  const { location, strokeWidth, text } = valueProps;
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-location-count={text}>
      <SketchedShape
        shape={{
          kind: "circle",
          cx: location.x,
          cy: location.y,
          r: LOCATION_BADGE_RADIUS,
        }}
        profile={sketch.shape}
        fill={color.elevated}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <LocationBadgeValue {...valueProps} />
    </g>
  );
}
