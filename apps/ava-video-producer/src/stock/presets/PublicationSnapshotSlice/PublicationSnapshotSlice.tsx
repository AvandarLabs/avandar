import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SnapshotCardFrame } from "./SnapshotCard/SnapshotCardFrame";
import { SnapshotCardHead } from "./SnapshotCard/SnapshotCardHead";
import { SNAPSHOT_CUES } from "./snapshotCues.constants";
import { SnapshotHeadings } from "./SnapshotHeadings";
import { SnapshotRowTrace } from "./SnapshotRowTrace";
import { SnapshotTable } from "./SnapshotTable/SnapshotTable";
import { useSnapshotType } from "./SnapshotTable/useSnapshotType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

/** Complete source table, selected slice, revision and later live edit. */
export type Props = GraphicProps & { input: Input };

/**
 * Chosen rows and columns are copied into a card of their own, which is then
 * closed as one revision. A later edit changes the source and not the copy.
 */
export function PublicationSnapshotSlice({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const opacity = getSteadyProgress({
    frame,
    from: 0,
    to: Math.min(reveal.duration, SNAPSHOT_CUES.openEnd),
    easing: reveal.easing,
  });
  const { copy, selection } = input;
  const table = { input, frame, accent, type: useSnapshotType(input) };
  return (
    <g opacity={opacity}>
      <SnapshotHeadings copy={copy} />
      <SnapshotCardFrame {...{ input, frame, accent }} />
      {selection.rowIds.map((rowId, index) => {
        return (
          <SnapshotRowTrace key={rowId} {...{ input, frame, accent, index }} />
        );
      })}
      <SnapshotTable {...table} snapshot={false} />
      <SnapshotTable {...table} snapshot />
      <SnapshotCardHead {...{ input, frame }} />
    </g>
  );
}
