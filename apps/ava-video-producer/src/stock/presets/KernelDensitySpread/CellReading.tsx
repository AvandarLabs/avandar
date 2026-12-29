import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CellOutline } from "./CellOutline";
import { CellValues } from "./CellValues";
import { getScaleOpacityFromIntensity } from "./getScaleOpacityFromIntensity";
import { KERNEL_CUES } from "./kernelCues.constants";
import { COLUMN } from "./kernelPlaces.constants";
import { ScaleTick } from "./ScaleTick";
import type { MarkedCell } from "./getMarkedCellFromInput";
import type { ReactNode } from "react";

type Props = {
  cell: MarkedCell;
  /** The value of the cell on this frame. */
  intensity: number;
  legendMaximum: number;
  frame: number;
  accent: string;
};

const SWATCH = { x: COLUMN.x + 3, y: 341, size: 13 } as const;

/** The value of the marked cell, on the scale and in figures. */
export function CellReading({
  cell,
  intensity,
  legendMaximum,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const share = Math.min(1, intensity / legendMaximum);
  return (
    <CueFadeIn
      frame={frame}
      cue={KERNEL_CUES.reading}
      last={KERNEL_CUES.readingWhole}
      step="reveal"
    >
      <ScaleTick share={share} />
      <StockRect
        x={SWATCH.x}
        y={SWATCH.y}
        width={SWATCH.size}
        height={SWATCH.size}
        fill={accent}
        fillOpacity={getScaleOpacityFromIntensity({
          intensity,
          legendMaximum,
          wash,
        })}
      />
      <CellOutline {...SWATCH} />
      <CellValues {...{ cell, intensity, frame }} />
    </CueFadeIn>
  );
}
