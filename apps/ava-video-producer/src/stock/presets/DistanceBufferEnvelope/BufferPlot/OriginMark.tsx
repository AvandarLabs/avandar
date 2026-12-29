import { getStagePoint } from "../bufferLayout.constants";
import { SmallMark } from "../SmallMark";
import type { Input } from "../DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; ink: string };

/** The dot, and the ring that shows around a location on the same spot. */
const RADII = { dot: 4, ring: 11 } as const;

/** The origin. It is no location, so it looks like none of them. */
export function OriginMark({
  input: { origin },
  ink,
}: Readonly<Props>): ReactNode {
  const { x: cx, y: cy } = getStagePoint(origin);
  return (
    <g>
      <circle
        data-origin-position={`${origin.x},${origin.y}`}
        {...{ cx, cy }}
        r={RADII.dot}
        fill={ink}
      />
      <SmallMark
        shape={{ kind: "circle", cx, cy, r: RADII.ring }}
        stroke={ink}
      />
    </g>
  );
}
