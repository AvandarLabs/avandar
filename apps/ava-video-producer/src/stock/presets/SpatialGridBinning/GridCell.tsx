import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { getGridGeometry } from "./getGridGeometry";
import { useGridTextSlots } from "./GridTextSlotsContext";
import type { makeGridSceneFromInputAndFrame } from "./makeGridSceneFromInputAndFrame";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  cell: ReturnType<typeof makeGridSceneFromInputAndFrame>["cells"][number];
  frame: number;
};
const OUTLINE_AT = 13;
const OUTLINE_FRAMES = 37;
/**
 * One ledger retains a separate header and twelve non-overlapping token slots.
 */
export function GridCell({ input, cell, frame }: Readonly<Props>): ReactNode {
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const geometry = getGridGeometry(input).cells[cell.index];
  const slots = useGridTextSlots();
  return (
    <g>
      <StockRect
        data-cell-count={cell.arrived}
        x={geometry.x}
        y={geometry.y}
        width={geometry.width}
        height={geometry.height}
        fill="none"
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
        opacity={motion.ramp(frame, OUTLINE_AT, motion.scale(OUTLINE_FRAMES))}
      />
      <GeospatialLabels
        slots={slots}
        ids={[`cells.${cell.index}.coordinates`, `cells.${cell.index}.count`]}
      />
    </g>
  );
}
