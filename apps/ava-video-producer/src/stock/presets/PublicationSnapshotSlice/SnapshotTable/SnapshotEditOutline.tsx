import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SNAPSHOT_CUES } from "../snapshotCues.constants";
import { useSnapshotStroke } from "../usePublishedSnapshotBox";
import {
  getSnapshotOutlineBox,
  type OutlineProps,
} from "./getSnapshotOutlineBox";
import type { ReactNode } from "react";

/** The outline of the pair that differs once the author edits the source. */
export function SnapshotEditOutline({
  cell,
  color,
  frame,
  snapshot,
}: Readonly<OutlineProps>): ReactNode {
  const strokeWidth = useSnapshotStroke("emphasis");
  const { mark, markEnd, edit, editEnd } = SNAPSHOT_CUES;
  return (
    <CueFadeIn
      data-edit-mark={snapshot ? "copy" : "source"}
      frame={frame}
      cue={snapshot ? edit : mark}
      last={snapshot ? editEnd : markEnd}
      step="press"
    >
      <SteadyRect
        {...getSnapshotOutlineBox(cell)}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </CueFadeIn>
  );
}
