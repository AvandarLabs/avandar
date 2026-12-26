import { FitText } from "../../primitives/FitText/FitText";
import { GridCellCount } from "./GridCellCount";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { makeGridSceneFromInputAndFrame } from "./makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

/** Paints the cell coordinate and animated arrival count for GridCell. */
export function GridCellLabels({
  cell,
  columns,
  rows,
  container,
}: Readonly<{
  cell: ReturnType<typeof makeGridSceneFromInputAndFrame>["cells"][number];
  columns: number;
  rows: number;
  container: TextFitContainer;
}>): ReactNode {
  return (
    <g>
      <FitText
        fit={{
          slotId: `cells.${cell.index}.coordinates`,
          fieldPath: ["grid"],
          container,
        }}
        text={`${cell.column + 1} · ${cell.row + 1}`}
        x={460 + (cell.column * 420) / columns}
        y={188 + (cell.row * 300) / rows}
        width={60}
        fontSize={12}
        maxLines={1}
        normalizeWhitespace
        breakLongWords
      />
      <GridCellCount
        index={cell.index}
        arrived={cell.arrived}
        total={cell.count}
        x={450 + ((cell.column + 1) * 420) / columns - 56}
        y={190 + (cell.row * 300) / rows}
        container={container}
      />
    </g>
  );
}
