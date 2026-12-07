import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  COMPARTMENT_HALF_STROKE,
  DETAIL_WINDOW_TOP,
} from "./DrillCompartmentGeometry.constants";
import { DrillLiteralLabel } from "./DrillLiteralLabel";
import type { ReactNode } from "react";

type Props = {
  group: string;
  index: number;
  opacity: number;
};

/** Renders a temporary subgroup compartment frame and its label. */
export function DrillSubgroupCompartment({
  group,
  index,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const container = {
    left: 44 + index * 292,
    top: DETAIL_WINDOW_TOP,
    width: 284,
    height: 266,
    radius: 0,
    stroke: COMPARTMENT_HALF_STROKE,
  };
  return (
    <g opacity={opacity}>
      <StockRect
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        fill="none"
        stroke={tokens.color.line}
      />
      <DrillLiteralLabel
        value={group}
        x={container.left + 12}
        y={310}
        width={container.width - 12}
        slotId={`subgroups.${index}.label`}
        fieldPath={["records"]}
        container={container}
      />
    </g>
  );
}
