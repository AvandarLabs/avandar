import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  box: StockTextRectangle;
  /** Corner radius of a smooth sheet. Hand-drawn sheets have none. */
  radius?: number;
  /** Data attributes that name the sheet in the drawing. */
  marker: Readonly<Record<`data-${string}`, string>>;
};
/** One sheet of the report, used by the header strip and by every page. */
export function ReportPaper({
  box,
  radius,
  marker,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const paint = {
    fill: tokens.color.surface,
    stroke: tokens.color.line,
    strokeWidth: scales.stroke(tokens.stroke.hairline),
  };
  return tokens.sketch.box.roughness === 0 ? (
    <StockRect {...marker} {...box} rx={radius} {...paint} />
  ) : (
    <g {...marker}>
      <SteadyShape
        shape={{ kind: "rect", ...box }}
        profile={tokens.sketch.box}
        {...paint}
      />
    </g>
  );
}
