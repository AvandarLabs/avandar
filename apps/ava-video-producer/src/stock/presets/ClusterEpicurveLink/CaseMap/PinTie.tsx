import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PinPlace } from "../clusterScene/findPinPlace";
import type { ReactNode } from "react";

type Props = { id: string; place: PinPlace; accent: string };

/** The size of the dot on the place itself. */
const DOT_RADIUS = 3;

/** The place a case was recorded in, and a line to the pin beside it. */
export function PinTie({
  id,
  place: { place, pin },
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const color = useQuietLineColor({ accent, on: "surface" });
  const width = useCappedStroke("hairline");
  return (
    <g data-pin-tie={id}>
      <SteadyShape
        shape={{ kind: "line", x1: place.x, y1: place.y, x2: pin.x, y2: pin.y }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={width}
      />
      <circle cx={place.x} cy={place.y} r={DOT_RADIUS} fill={color} />
    </g>
  );
}
