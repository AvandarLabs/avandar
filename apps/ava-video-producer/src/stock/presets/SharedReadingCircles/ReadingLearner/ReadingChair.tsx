import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReaderState } from "../useReadingState";
import type { ReactNode } from "react";

type Props = { accent: string; chair: ReaderState["chair"]; learnerId: string };

/** The seat, under the feet of a reader at the origin. */
const SEAT_Y = 17;
const CORNERS = [
  { x: -13, y: 6 },
  { x: -13, y: 0 },
  { x: 13, y: 0 },
  { x: 13, y: 6 },
];

/** A chair that turns to the book. It waits when its reader is on the way. */
export function ReadingChair({
  accent,
  chair: { x, y, tilt },
  learnerId,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const points = CORNERS.map((corner) => {
    const turnedX = corner.x * cos - corner.y * sin;
    const turnedY = SEAT_Y + corner.x * sin + corner.y * cos;
    return `${turnedX} ${turnedY}`;
  });
  return (
    <g data-reading-seat={learnerId} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: `M${points.join(" L")}` }}
        profile={sketch.shape}
        stroke={useQuietLineColor({ accent, on: "ground" })}
        strokeWidth={Math.min(useCappedStroke("default"), 2.5)}
      />
    </g>
  );
}
