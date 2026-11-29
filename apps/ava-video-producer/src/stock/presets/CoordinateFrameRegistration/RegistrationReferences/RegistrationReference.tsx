import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRegistrationReferenceGeometry } from "../getRegistrationReferenceGeometry";
import type { makeRegisteredLandmarksFromInputAndFrame } from "../makeRegisteredLandmarksFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  point: ReturnType<typeof makeRegisteredLandmarksFromInputAndFrame>[number];
};

/** One reference site: its leader, fixed target ring, and source ghost. */
export function RegistrationReference({ point }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const geometry = getRegistrationReferenceGeometry(point);
  const hairline = shapes.stroke(stroke.hairline);
  return (
    <g>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${geometry.target.x} ${geometry.target.y} L${geometry.leader.x} ${geometry.leader.y}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeDasharray={atomic.dash.short.join(" ")}
        fill="none"
        strokeWidth={hairline}
      />
      <SketchedShape
        data-stationary-target={point.id}
        shape={{
          kind: "circle",
          cx: geometry.target.x,
          cy: geometry.target.y,
          r: geometry.target.radius,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={color.positive}
        strokeWidth={hairline}
      />
      <circle
        cx={geometry.source.x}
        cy={geometry.source.y}
        r={geometry.source.radius}
        fill={color.inactive}
        fillOpacity={atomic.opacity["30"]}
      />
    </g>
  );
}
