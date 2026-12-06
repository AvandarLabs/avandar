import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { PublishedSnapshotFrame } from "./PublishedSnapshotFrame";
import { SnapshotCells } from "./SnapshotCells";
import { SnapshotHeadings } from "./SnapshotHeadings";
import { SnapshotRowGuide } from "./SnapshotRowGuide";
import { usePublicationSnapshotSlicePresentation } from "./usePublicationSnapshotSlicePresentation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

const CONTEXT_FITS = [
  { slotId: "copy.context", fieldPath: ["copy", "context"] },
  { slotId: "copy.source", fieldPath: ["copy", "source"] },
  { slotId: "copy.result", fieldPath: ["copy", "result"] },
];

/** Complete source table, selected slice, revision and later live edit. */
export type Props = GraphicProps & { input: Input };
/**
 * Copies a bounded selection, then changes only the live table's authored cell.
 */
export function PublicationSnapshotSlice({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const presentation = usePublicationSnapshotSlicePresentation({
    input,
    frame,
    accent,
    id,
  });
  return (
    <g opacity={presentation.motion.reveal(frame, 0)}>
      <LabelSlots
        fits={CONTEXT_FITS}
        labels={[
          [input.copy.context, 52, 40, 856, 18, 2],
          [input.copy.source, 52, 90, 400, 12, 3],
          [input.copy.result, 508, 90, 400, 12, 3],
        ]}
      />
      <PublishedSnapshotFrame {...presentation} />
      <SnapshotHeadings input={input} frame={frame} />
      {input.selection.rowIds.map((rowId, selectedRow) => {
        return (
          <SnapshotRowGuide
            key={rowId}
            {...{ input, frame, accent }}
            selectedRow={selectedRow}
          />
        );
      })}
      <SnapshotCells {...{ input, frame, accent }} />
    </g>
  );
}
