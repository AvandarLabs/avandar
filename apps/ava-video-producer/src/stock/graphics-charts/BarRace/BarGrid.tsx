import { Text } from "../../graphics-common/Text";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLOT, SCALE_BASELINE, SCALE_VALUES } from "./BarRace.constants";
import type { ReactNode } from "react";

/** The one scale behind every bar, with its lines and their values. */
export function BarGrid(): ReactNode {
  const { color, alpha, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return SCALE_VALUES.map((value) => {
    const x = PLOT.left + value * PLOT.unitLength;
    return (
      <g key={value}>
        <SteadyShape
          shape={{ kind: "line", x1: x, y1: PLOT.top, x2: x, y2: PLOT.bottom }}
          profile={sketch.shape}
          stroke={color.line}
          strokeOpacity={alpha.guide}
          strokeWidth={shapes.stroke(stroke.hairline)}
        />
        <Text role="footnote" x={x} y={SCALE_BASELINE} anchor="middle">
          {value}
        </Text>
      </g>
    );
  });
}
