import {
  STATUS_PROGRESS_MAX,
  STATUS_TRACK_WIDTH,
  TRACK_CORNER,
} from "./StatusCycle.constants";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status progress layer for StatusCycle. */
export function StatusProgress(props: Readonly<Props>): ReactNode {
  return (
    <>
      <rect
        x={212}
        y={363}
        width={STATUS_TRACK_WIDTH}
        height={6}
        rx={props.shapes.corner(TRACK_CORNER)}
        fill={props.color.line}
      />
      <rect
        x={212}
        y={363}
        width={(STATUS_TRACK_WIDTH * props.percent) / STATUS_PROGRESS_MAX}
        height={6}
        rx={props.shapes.corner(TRACK_CORNER)}
        fill={props.accent}
      />
    </>
  );
}
