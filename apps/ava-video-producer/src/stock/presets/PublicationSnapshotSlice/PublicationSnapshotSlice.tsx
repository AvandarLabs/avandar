import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPublicationSnapshotSliceTextSlots } from "./getPublicationSnapshotSliceTextSlots/getPublicationSnapshotSliceTextSlots";
import { PublishedSnapshotFrame } from "./PublishedSnapshotFrame";
import { SnapshotCell } from "./SnapshotCell/SnapshotCell";
import { SnapshotHeadings } from "./SnapshotHeadings";
import { SnapshotRowGuide } from "./SnapshotRowGuide";
import { usePublicationSnapshotSlicePresentation } from "./usePublicationSnapshotSlicePresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

const TOP_IDS = ["copy.context", "copy.source", "copy.result"] as const;

/** Complete source table, selected slice, revision and later live edit. */
export type Props = GraphicProps & { input: Input };
/**
 * Copies a bounded selection, then changes only the live table's authored cell.
 */
export function PublicationSnapshotSlice(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = usePublicationSnapshotSlicePresentation(props);
  const slots = getPublicationSnapshotSliceTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={presentation.motion.reveal(frame, 0)}>
        <CheckedLabels slots={slots} ids={TOP_IDS} />
        <PublishedSnapshotFrame {...presentation} />
        <SnapshotHeadings input={input} frame={frame} />
        {input.selection.rowIds.map((rowId, selectedRow) => {
          return (
            <SnapshotRowGuide
              key={rowId}
              input={input}
              frame={frame}
              accent={accent}
              selectedRow={selectedRow}
            />
          );
        })}
        {[false, true].flatMap((snapshot) => {
          return input.table.rows.flatMap((_row, rowIndex) => {
            return input.table.columns.map((_column, columnIndex) => {
              return (
                <SnapshotCell
                  key={`${snapshot}:${rowIndex}:${columnIndex}`}
                  input={input}
                  frame={frame}
                  accent={accent}
                  rowIndex={rowIndex}
                  columnIndex={columnIndex}
                  snapshot={snapshot}
                />
              );
            });
          });
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
