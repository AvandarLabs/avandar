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
  const theme = GraphicThemeHooks.useGraphicTheme();
  const presentation = usePublicationSnapshotSlicePresentation(props);
  const slots = getPublicationSnapshotSliceTextSlots({
    input: props.input,
    theme,
  });

  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={presentation.motion.reveal(props.frame, 0)}>
        <CheckedLabels slots={slots} ids={TOP_IDS} />
        <PublishedSnapshotFrame {...presentation} />
        <SnapshotHeadings input={props.input} frame={props.frame} />
        {props.input.selection.rowIds.map((rowId, selectedRow) => {
          return (
            <SnapshotRowGuide
              key={rowId}
              input={props.input}
              frame={props.frame}
              accent={props.accent}
              selectedRow={selectedRow}
            />
          );
        })}
        {[false, true].flatMap((snapshot) => {
          return props.input.table.rows.flatMap((row, rowIndex) => {
            return props.input.table.columns.map((column, columnIndex) => {
              return (
                <SnapshotCell
                  key={`${snapshot}:${rowIndex}:${columnIndex}`}
                  input={props.input}
                  frame={props.frame}
                  accent={props.accent}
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
