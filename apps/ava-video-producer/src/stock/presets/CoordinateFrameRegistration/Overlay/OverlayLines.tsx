import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GridLine } from "../Grids/GridLine";
import { AXES, GRID, type Axis } from "../registrationPlaces.constants";
import {
  getOverlayTicks,
  isInGrid,
  type AxisTransform,
} from "./getOverlayAxis";
import type { ReactNode } from "react";

type Props = {
  transforms: Readonly<Record<Axis, AxisTransform>>;
  /** The way of the second grid to its place, from 0 to 1. */
  progress: number;
  color: string;
  clipId: string;
};

/**
 * The second grid's lines over the first grid, cut at its frame. A line that
 * leaves the frame is not moved back in: only its paint ends there.
 */
export function OverlayLines({
  transforms,
  progress,
  color,
  clipId,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("hairline");
  const { top, size } = GRID;
  const left = GRID.left.source;
  return (
    <g>
      <clipPath id={clipId}>
        {/* The frame's own line is part of it. */}
        <rect
          x={left - strokeWidth / 2}
          y={top - strokeWidth / 2}
          width={size + strokeWidth}
          height={size + strokeWidth}
        />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        {AXES.flatMap((axis) => {
          return getOverlayTicks({ transform: transforms[axis], progress })
            .filter(({ at }) => {
              return isInGrid(at);
            })
            .map(({ value, at }) => {
              const name = `${axis}:${value}`;
              return (
                <g key={name} data-overlay-line={name}>
                  <GridLine grid="source" {...{ axis, at, color }} />
                </g>
              );
            });
        })}
      </g>
    </g>
  );
}
