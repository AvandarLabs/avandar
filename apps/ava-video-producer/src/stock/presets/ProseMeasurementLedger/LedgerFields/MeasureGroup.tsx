import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { COLUMNS, GROUP_PADDING, ROW_Y } from "../ledgerLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The height of the fields in it. */
  height: number;
  stroke: string;
  strokeWidth: number;
  opacity?: number;
};

const LEFT = COLUMNS.qualifier.x - GROUP_PADDING;
const WIDTH = COLUMNS.unit.x + COLUMNS.unit.width + GROUP_PADDING - LEFT;

/** The frame that keeps the qualifier, the value and the unit together. */
export function MeasureGroup({ height, ...line }: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-measure-group="true"
      {...line}
      x={LEFT}
      y={ROW_Y - GROUP_PADDING}
      width={WIDTH}
      height={height + 2 * GROUP_PADDING}
      rx={scales.corner(corner.chip)}
      fill="none"
    />
  );
}
