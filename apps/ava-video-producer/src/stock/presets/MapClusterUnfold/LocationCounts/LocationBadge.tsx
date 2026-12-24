import {
  useCardInk,
  useCopyFill,
} from "../../../primitives/RoomyLabel/useCardInk";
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
  const color = useCardInk("copy");
  return (
    <>
      {leader ? (
        <path
          data-count-leader={text}
          d={`M${leader.from.x} ${leader.from.y} L${leader.to.x} ${leader.to.y}`}
          fill="none"
          stroke={paint.mark}
          strokeWidth={paint.lineWidth}
        />
      ) : undefined}
      <g data-location-count={text}>
        <CountRing {...{ x, y, accent, strokeWidth }} />
        <LocationBadgeValue {...valueProps} color={color} />
      </g>
    </>
  );
}
