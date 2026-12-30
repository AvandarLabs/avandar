import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RouteBox } from "../batteryRoute/getRouteShapeFromPoints/getRouteShapeFromPoints";
import type { ReactNode } from "react";

type Props = { box: RouteBox; isActive: boolean; color: string };

/** Height of the bar under the active tab. */
const BAR_HEIGHT = 4;

/** The outline of a tab. The active one is tinted and stands on a bar. */
export function TabFrame({ box, isActive, color }: Readonly<Props>): ReactNode {
  const { alpha, stroke, ...tokens } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const rx = scales.corner(tokens.corner.chip);
  if (!isActive) {
    return (
      <SteadyRect
        {...{ ...box, rx }}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(stroke.hairline)}
      />
    );
  }
  return (
    <>
      <SteadyRect
        {...{ ...box, rx }}
        fill={color}
        fillOpacity={scales.wash(alpha.tint)}
        stroke={color}
        strokeWidth={scales.stroke(stroke.default)}
      />
      <rect
        {...{ ...box, y: box.y + box.height }}
        height={BAR_HEIGHT}
        fill={color}
      />
    </>
  );
}
