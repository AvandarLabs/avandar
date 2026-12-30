import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  y: number;
};

/** Draws the sketched horizontal divider beneath one ScanRow. */
export function RowDivider({ y }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const hairline = shapes.stroke(stroke.hairline);
  return (
    <SketchedShape
      shape={{ kind: "path", d: `M176 ${y + 29} H821` }}
      profile={sketch.shape}
      stroke={color.line}
      strokeOpacity={atomic.opacity["60"]}
      strokeWidth={hairline}
    />
  );
}
