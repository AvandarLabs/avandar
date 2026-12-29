import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SOURCE_HEIGHT, SOURCE_WIDTH } from "./SourceMerge.constants";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = { x: number; y: number; children: ReactNode };

/**
 * The themed panel behind one source. It is drawn here and not as a `Panel`
 * because its outline may only get as wide as the chip beside it allows.
 */
export function SourceCard({ x, y, children }: Readonly<Props>): ReactNode {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const filter = GraphicThemeHooks.useGraphicFilter(
    "components.Panel.elevation",
  );
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { card } = useMergeLines();
  return (
    <g filter={filter}>
      <StockRect
        x={x}
        y={y}
        width={SOURCE_WIDTH}
        height={SOURCE_HEIGHT}
        rx={scales.corner(panel.radius)}
        fill={panel.fill}
        stroke={panel.stroke}
        strokeWidth={card}
      />
      {children}
    </g>
  );
}
