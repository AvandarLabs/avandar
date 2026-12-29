import { StockRect } from "../primitives/StockRect";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  width: number;
  color: string;
};

const PILL_PROPS = { name: "Pill", props: {} } as const;

/** The themed rounded box behind a `Pill`'s label. */
export function PillShape({ x, y, width, color }: Readonly<Props>): ReactNode {
  const pill = GraphicThemeHooks.useGraphicProps(PILL_PROPS);
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockRect
      x={x}
      y={y}
      width={width}
      height={pill.height}
      rx={scales.corner(Math.min(pill.radius, pill.height / 2))}
      fill={color}
      fillOpacity={scales.wash(pill.fillAlpha)}
      stroke={color}
      strokeOpacity={pill.strokeAlpha}
    />
  );
}
