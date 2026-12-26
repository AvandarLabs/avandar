import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSnapshotRowSpan } from "../getSnapshotRowSpan";
import {
  getSnapshotColumn,
  getSnapshotRowHeight,
  SNAPSHOT_TOP,
} from "../snapshotLayoutHelpers";
import { useSnapshotStroke } from "../usePublishedSnapshotBox";
import type { Input } from "../PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The places of the copy whose rows have not arrived yet. */
export function SnapshotEmptySlots({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useSnapshotStroke("hairline");
  const { rowIds, columnIds } = input.selection;
  const height = getSnapshotRowHeight(input);
  return rowIds.flatMap((rowId, index) => {
    const { contact } = getSnapshotRowSpan({ index, numRows: rowIds.length });
    return frame >= contact
      ? []
      : columnIds.map((columnId, columnIndex) => {
          const { left, width } = getSnapshotColumn({
            side: "result",
            index: columnIndex,
            numColumns: columnIds.length,
          });
          return (
            <SteadyRect
              key={JSON.stringify([rowId, columnId])}
              data-empty-slot={`${rowId}:${columnId}`}
              x={left}
              y={SNAPSHOT_TOP + index * height}
              width={width}
              height={height}
              fill="none"
              stroke={color.line}
              strokeWidth={strokeWidth}
            />
          );
        });
  });
}
