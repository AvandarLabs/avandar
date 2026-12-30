import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The hatch of an area without a reading, on the map and in its key. */
export function ObservationHatchDefinition({
  patternId,
}: Readonly<{ patternId: string }>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <defs>
      <pattern
        id={patternId}
        width={8}
        height={8}
        patternUnits="userSpaceOnUse"
      >
        <SketchedShape
          shape={{
            kind: "path",
            d: "M -2 2 L 2 -2 M 0 8 L 8 0 M 6 10 L 10 6",
          }}
          profile={sketch.shape}
          stroke={color.inactive}
          strokeWidth={scales.stroke(stroke.hairline)}
        />
      </pattern>
    </defs>
  );
}
