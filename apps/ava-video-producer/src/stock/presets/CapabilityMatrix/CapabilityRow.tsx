import { FitText } from "../../primitives/FitText/FitText";
import { CapabilityRowCells } from "./CapabilityRowCells";
import { getRowCue } from "./capabilitySchedule";
import { useCapabilityFade } from "./useCapabilityFade";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  row: Input["capabilities"][number];
  index: number;
  frame: number;
};
/** Frames a row stands complete at least before the next one appears. */
const ROW_REST = 2;
/** One row with its label and all its cells, which always appear together. */
export function CapabilityRow({
  input,
  row,
  index,
  frame,
}: Readonly<Props>): ReactNode {
  const numRows = input.capabilities.length;
  const opacity = useCapabilityFade({
    frame,
    cue: getRowCue({ index, numRows }),
    end: getRowCue({ index: index + 1, numRows }) - ROW_REST,
    length: "reveal",
  });
  const y = 176 + index * 66;
  const columnWidth = 606 / input.options.length;
  const label = {
    text: row.label,
    x: 70,
    y: y + 19,
    width: 216,
    fontSize: 16 as const,
    maxLines: 3,
  };
  return (
    <g data-capability={row.id} opacity={opacity}>
      <g aria-label={row.label}>
        <FitText
          {...label}
          fit={{
            slotId: `capabilities.${row.id}.label`,
            fieldPath: ["capabilities", index, "label"],
            bounds: { x: 54.5, y: y + 0.5, width: 247, height: 65 },
          }}
          breakLongWords
          normalizeWhitespace
        />
      </g>
      <CapabilityRowCells {...{ input, row, index, y, columnWidth }} />
    </g>
  );
}
