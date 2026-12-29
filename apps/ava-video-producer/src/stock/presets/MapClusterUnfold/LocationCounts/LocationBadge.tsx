import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CountRing } from "../CountRing";
import { LocationBadgeValue } from "./LocationBadgeValue";
import type { CountPlace } from "../useClusterScene/getRestLayout";
import type { ClusterPaint } from "../useClusterScene/useClusterPaint";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof LocationBadgeValue>,
  "shouldPaint" | "color" | "location"
> & {
  location: CountPlace;
  accent: string;
  paint: ClusterPaint;
};

/**
 * Draws a visible count ring and its value for `LocationCounts`, with a short
 * line to its place where that has no room for the ring.
 */
export function LocationBadge({
  accent,
  paint,
  ...valueProps
}: Readonly<Props>): ReactNode {
  const { location, strokeWidth, text } = valueProps;
  const { x, y, leader } = location;
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const color = useCardInk("copy");
  return (
    <>
      {leader ? (
        <g data-count-leader={text}>
          <SteadyShape
            shape={{
              kind: "line",
              x1: leader.from.x,
              y1: leader.from.y,
              x2: leader.to.x,
              y2: leader.to.y,
            }}
            profile={sketch.shape}
            stroke={paint.mark}
            strokeWidth={paint.leaderWidth}
          />
        </g>
      ) : undefined}
      <g data-location-count={text}>
        <CountRing {...{ x, y, accent, strokeWidth }} />
        <LocationBadgeValue {...valueProps} color={color} />
      </g>
    </>
  );
}
