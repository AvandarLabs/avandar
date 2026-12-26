import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SNAPSHOT_CUES } from "../snapshotCues.constants";
import { useSnapshotStroke } from "../usePublishedSnapshotBox";
import {
  getSnapshotOutlineBox,
  type OutlineProps,
} from "./getSnapshotOutlineBox";
import type { ReactNode } from "react";

/** The latest a stagger of the theme lets the last chosen cell start. */
const LATEST_START = 31;

/** The outline of the choice. A row has a heavier one while it is copied. */
export function SnapshotChoiceOutline({
  cell,
  color,
  frame,
  snapshot,
  order,
}: Readonly<OutlineProps & { order: number }>): ReactNode {
  const { stagger } = GraphicThemeHooks.useGraphicMotion();
  const usual = useSnapshotStroke("default");
  const strong = useSnapshotStroke("emphasis");
  const isStrong = cell.isActive && !snapshot;
  const identity = `${cell.rowId}:${cell.columnId}`;
  const outline = (
    <SteadyRect
      {...getSnapshotOutlineBox(cell)}
      stroke={color}
      strokeWidth={isStrong ? strong : usual}
    />
  );
  const { choose, chooseEnd } = SNAPSHOT_CUES;
  return snapshot ? (
    <g data-chosen-copy={identity}>{outline}</g>
  ) : (
    <CueFadeIn
      data-chosen-cell={identity}
      frame={frame}
      cue={Math.min(choose + order * (stagger.list || 0), LATEST_START)}
      last={chooseEnd}
      step="reveal"
    >
      {outline}
    </CueFadeIn>
  );
}
