import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The handle on the rim, which the spokes turn with. */
  handle: { x: number; y: number };
  color: string;
};

const { bank, wheel } = STORMWATER_PLACES;
const HANDLE_RADIUS = 5;
/** Half of the width of the post's foot. */
const FOOT = 9;

/** The wheel on its post that sets both outlets, seen from the side. */
export function OutletWheel({ handle, color }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const line = {
    profile: sketch.shape,
    stroke: color,
    strokeWidth: useCappedStroke("default"),
  };
  const { x, y, radius } = wheel;
  const [dx, dy] = [handle.x - x, handle.y - y];
  // The foot stands on the line of the ground, not in it.
  const footY = bank.y - line.strokeWidth;
  return (
    <g data-gate="physical">
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${x} ${y + radius} V${footY} M${x - FOOT} ${footY} H${x + FOOT}`,
        }}
      />
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: x, cy: y, r: radius }}
      />
      <SteadyShape
        {...line}
        shape={{
          kind: "path",
          d: `M${x - dx} ${y - dy} L${handle.x} ${handle.y} M${x - dy} ${
            y + dx
          } L${x + dy} ${y - dx}`,
        }}
      />
      <circle
        data-handle="contact"
        cx={handle.x}
        cy={handle.y}
        r={HANDLE_RADIUS}
        fill={color}
      />
    </g>
  );
}
