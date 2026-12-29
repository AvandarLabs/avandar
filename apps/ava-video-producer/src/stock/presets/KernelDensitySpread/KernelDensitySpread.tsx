import { CellReading } from "./CellReading";
import { getMarkedCellFromInput } from "./getMarkedCellFromInput";
import { KERNEL_CUES } from "./kernelCues.constants";
import { KernelField } from "./KernelField";
import { KernelLabels } from "./KernelLabels";
import { KernelRadius } from "./KernelRadius";
import { KernelRims } from "./KernelRims";
import { KernelScale } from "./KernelScale";
import { MarkedCellOutline } from "./MarkedCellOutline";
import { SourceMarks } from "./SourceMarks";
import { useKernelState } from "./useKernelState";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The same points under two smoothing radii. The points add up to one field,
 * then the radius changes and the field with it. The points and the scale of
 * the colors stay as they are, and one marked cell gives its value for both.
 */
export function KernelDensitySpread({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { points, gridSize, legendMaximum, showKernels, labels } = input;
  const { radius, shares, cells } = useKernelState({ input, frame });
  const marked = getMarkedCellFromInput(input);
  return (
    <g data-legend-maximum={legendMaximum}>
      <g data-kernel-plot="field">
        <KernelField {...{ cells, gridSize, legendMaximum, accent }} />
        {marked ? (
          <MarkedCellOutline {...{ index: marked.index, gridSize, frame }} />
        ) : undefined}
        {showKernels || frame < KERNEL_CUES.spread ? (
          <KernelRims {...{ points, radius, shares, frame, accent }} />
        ) : undefined}
      </g>
      <SourceMarks points={points} />
      <KernelLabels {...{ labels, points }} />
      <KernelRadius {...{ input, radius, frame }} />
      <KernelScale {...{ legendMaximum, accent }} />
      {marked ? (
        <CellReading
          {...{ legendMaximum, frame, accent }}
          cell={marked}
          intensity={cells[marked.index].intensity}
        />
      ) : undefined}
    </g>
  );
}
