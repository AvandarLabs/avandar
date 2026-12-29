import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { CellOutline } from "./CellOutline";
import { KERNEL_CUES } from "./kernelCues.constants";
import { PLOT } from "./kernelPlaces.constants";
import type { ReactNode } from "react";

type Props = { index: number; gridSize: number; frame: number };

/** The outline of the marked cell in the field, once the field stands. */
export function MarkedCellOutline({
  index,
  gridSize,
  frame,
}: Readonly<Props>): ReactNode {
  const size = PLOT.size / gridSize;
  return (
    <CueFadeIn
      frame={frame}
      cue={KERNEL_CUES.reading}
      last={KERNEL_CUES.readingWhole}
      step="reveal"
    >
      <CellOutline
        data-marked-cell={index}
        x={PLOT.x + (index % gridSize) * size}
        y={PLOT.y + Math.floor(index / gridSize) * size}
        size={size}
      />
    </CueFadeIn>
  );
}
