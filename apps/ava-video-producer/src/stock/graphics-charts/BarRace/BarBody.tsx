import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR_CORNER, PLOT, ROW, WIDEST_LINE } from "./BarRace.constants";
import type { BarDrawing } from "./raceGeometry/getRaceDrawing";
import type { ReactNode } from "react";

type Props = { drawing: BarDrawing; color: string; hatchId: string };

/** The fill, wash, outline and hatch of a bar that has a length. */
export function BarBody({
  drawing: { value, box },
  color,
  hatchId,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { stroke, alpha } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const outline = Math.min(shapes.stroke(stroke.hairline), WIDEST_LINE);
  const body = {
    x: PLOT.left,
    y: box.top,
    width: value * PLOT.unitLength,
    height: ROW.height,
    rx: shapes.corner(BAR_CORNER),
  };
  return (
    <>
      <rect {...body} fill={color} fillOpacity={atomic.opacity["85"]} />
      <SteadyRect
        {...body}
        fill={color}
        fillOpacity={shapes.wash(alpha.tint)}
        stroke={color}
        // The half outside the bar is masked away.
        strokeWidth={2 * outline}
      />
      <rect {...body} fill={`url(#${hatchId})`} />
    </>
  );
}
