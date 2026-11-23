import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBufferMapPoint } from "./getBufferMapGeometry";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  location: Input["locations"][number];
  accent: string;
};
/** Source geometry remains fixed regardless of the chosen radius. */
export function BufferSourceMarker({
  input,
  location,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = shapes.stroke(stroke.hairline);
  const center = getBufferMapPoint(location);
  const origin = getBufferMapPoint(input.origin);
  const distance = Math.hypot(
    location.x - input.origin.x,
    location.y - input.origin.y,
  );
  return (
    <g>
      {input.showDistances ? (
        <SketchedShape
          shape={{
            kind: "line",
            x1: origin.cx,
            y1: origin.cy,
            x2: center.cx,
            y2: center.cy,
          }}
          profile={sketch.shape}
          stroke={color.line}
          strokeDasharray={atomic.dash.short.join(" ")}
          strokeWidth={hairline}
        />
      ) : undefined}
      <SketchedShape
        data-location-position={`${location.x},${location.y}`}
        shape={{ kind: "circle", ...center, r: 5 }}
        profile={sketch.shape}
        fill={distance <= input.radiusUnits ? accent : color.highlight}
        stroke={color.ground}
        strokeWidth={hairline}
      />
    </g>
  );
}
