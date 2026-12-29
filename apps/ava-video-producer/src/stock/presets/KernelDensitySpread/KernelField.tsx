import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getScaleOpacityFromIntensity } from "./getScaleOpacityFromIntensity";
import { PLOT } from "./kernelPlaces.constants";
import type { KernelCell } from "./getKernelCells";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "gridSize" | "legendMaximum"> & {
  cells: readonly KernelCell[];
  accent: string;
};

const CELL_STROKE = 0.5;

/** The whole grid, every cell in the color of its value. */
export function KernelField({
  cells,
  gridSize,
  legendMaximum,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { stroke, wash } = GraphicThemeHooks.useGraphicShapeScales();
  const size = PLOT.size / gridSize;
  return cells.map(({ x, y, intensity }) => {
    return (
      <SteadyRect
        key={`${x}:${y}`}
        data-cell-intensity={intensity}
        x={PLOT.x + x * PLOT.scale - size / 2}
        y={PLOT.y + y * PLOT.scale - size / 2}
        width={size}
        height={size}
        stroke={color.line}
        strokeWidth={stroke(CELL_STROKE)}
        fill={accent}
        fillOpacity={getScaleOpacityFromIntensity({
          intensity,
          legendMaximum,
          wash,
        })}
      />
    );
  });
}
