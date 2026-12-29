import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  GROUP_PADDING,
  type LedgerColumns,
  ROW_Y,
} from "../ledgerLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The height of the fields in it. */
  height: number;
  columns: LedgerColumns;
  stroke: string;
  strokeWidth: number;
  opacity?: number;
};

/** The frame that keeps the qualifier, the value and the unit together. */
export function MeasureGroup({
  height,
  columns: { qualifier, unit },
  ...line
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = qualifier.x - GROUP_PADDING;
  return (
    <SteadyRect
      data-measure-group="true"
      {...line}
      x={left}
      y={ROW_Y - GROUP_PADDING}
      width={unit.x + unit.width + GROUP_PADDING - left}
      height={height + 2 * GROUP_PADDING}
      rx={scales.corner(corner.chip)}
      fill="none"
    />
  );
}
