import { Motion } from "../../../../motion";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR_HEIGHT, type ChartRowLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  /** The category it stands for. */
  id: string;
  /** Its left end. */
  x: number;
  row: ChartRowLayout;
  /** How far it has softened. */
  soften: number;
  accent: string;
};

/** A bar's corner before the corner style scales it. */
const BAR_CORNER = 2;

/** The bar of one category, which only ever changes its strength. */
export function CategoryBar({
  id,
  x,
  row,
  soften,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g
      data-bar-emphasis={id}
      opacity={Motion.mix({ t: soften, from: 1, to: atomic.opacity["35"] })}
    >
      <rect
        data-chart-bar={id}
        x={x}
        y={row.centerY - BAR_HEIGHT / 2}
        width={row.barWidth}
        height={BAR_HEIGHT}
        rx={scales.corner(BAR_CORNER)}
        fill={accent}
      />
    </g>
  );
}
