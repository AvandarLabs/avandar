import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULER } from "../classBreakPlaces.constants";
import { useClassBreakStroke } from "../useClassBreakStroke";
import { useClassPaint } from "../useClassPaint";
import type { ReactNode } from "react";

const { left, width, height } = RULER;
const top = RULER.y - height / 2;

/** The scale: the low class to the left of the border, the high one after. */
export function RulerScale({
  x,
  accent,
}: Readonly<{ x: number; accent: string }>): ReactNode {
  const { line } = GraphicThemeHooks.useGraphicTokens().color;
  const { low, high } = useClassPaint(accent);
  const strokeWidth = useClassBreakStroke("hairline");
  const band = { y: top, height };
  return (
    <>
      <rect
        data-class-part="low"
        {...band}
        x={left}
        width={x - left}
        fill={low.fill}
        fillOpacity={low.fillOpacity}
      />
      <rect
        data-class-part="high"
        {...{ ...band, x }}
        width={left + width - x}
        fill={high.fill}
        fillOpacity={high.fillOpacity}
      />
      <SteadyRect
        {...{ ...band, x: left, width, strokeWidth }}
        fill="none"
        stroke={line}
      />
    </>
  );
}
