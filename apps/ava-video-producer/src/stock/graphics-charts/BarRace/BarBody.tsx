import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR_CORNER, PLOT, ROW, WIDEST_LINE } from "./BarRace.constants";
import type { BarColors } from "./BarRace.types";
import type { BarDrawing } from "./raceGeometry/getRaceDrawing/getRaceDrawing";
import type { ReactNode } from "react";

type Props = { drawing: BarDrawing; colors: BarColors; hatchId: string };

/** The fill, wash, outline and hatch of a bar that has a length. */
export function BarBody({
  drawing: { value, box },
  colors,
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
      <rect {...body} fill={colors.body} fillOpacity={atomic.opacity["85"]} />
      <SteadyRect
        {...body}
        fill={colors.body}
        fillOpacity={shapes.wash(alpha.tint)}
        stroke={colors.mark}
        // The half outside the bar is masked away.
        strokeWidth={2 * outline}
      />
      <rect {...body} fill={`url(#${hatchId})`} />
    </>
  );
}
