import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GridCellLabels } from "./GridCellLabels";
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
  const { columns, rows } = input.grid;
  const bounds = {
    x: 450 + (cell.column * 420) / columns,
    y: 164 + (cell.row * 300) / rows,
    width: 420 / columns,
    height: 300 / rows,
  };
  // The labels stay fixed while their cell outline appears.
  const halfStroke = shapes.stroke(stroke.hairline) / 2;
  const container = {
    left: bounds.x,
    top: bounds.y,
    width: bounds.width,
    height: bounds.height,
    radius: 0,
    stroke: halfStroke,
  };
  return (
    <g>
      <StockRect
        data-cell-count={cell.arrived}
        {...bounds}
        fill="none"
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
        opacity={motion.ramp(frame, OUTLINE_AT, motion.scale(OUTLINE_FRAMES))}
      />
      <GridCellLabels {...{ cell, columns, rows, container }} />
    </g>
  );
}
