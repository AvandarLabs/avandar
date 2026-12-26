import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRouteStretches } from "./getRouteStretches";
import { getSnapshotRowSpan } from "./getSnapshotRowSpan";
import { getSnapshotRoute } from "./snapshotLayoutHelpers";
import { useSnapshotStroke } from "./usePublishedSnapshotBox";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string; index: number };

/** The heaviest line that passes between two columns clear of their cells. */
const HEAVIEST = 2;

/** How far one line has come on a frame, from 0 to 1 on its arrival. */
function useTraceProgress({
  frame,
  from,
  contact,
}: Readonly<{ frame: number; from: number; contact: number }>): number {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  return getCueProgress({
    frame,
    cue: from,
    frames: contact - from,
    last: contact,
    easing: travel.easing,
  });
}

/**
 * The line that brings one chosen row to its place in the copy. It reaches
 * that place on the frame the row appears there, and is gone a frame later.
 */
export function SnapshotRowTrace({
  input,
  frame,
  accent,
  index,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useSnapshotStroke("default"), HEAVIEST);
  const { from, contact } = getSnapshotRowSpan({
    index,
    numRows: input.selection.rowIds.length,
  });
  const progress = useTraceProgress({ frame, from, contact });
  if (frame < from || frame >= contact + 1) {
    return undefined;
  }
  const line = { profile: sketch.shape, stroke: accent, strokeWidth };
  const route = getSnapshotRoute({ input, index });
  return (
    <g
      data-copy-source-row={input.selection.rowIds[index]}
      opacity={Math.min(1, contact + 1 - frame)}
    >
      {getRouteStretches({ route, progress }).map(({ from: start, to }) => {
        return (
          <SteadyShape
            key={`${start.x},${start.y}`}
            shape={{
              kind: "line",
              x1: start.x,
              y1: start.y,
              x2: to.x,
              y2: to.y,
            }}
            {...line}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}
