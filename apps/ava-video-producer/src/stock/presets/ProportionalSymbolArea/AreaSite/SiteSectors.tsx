import { AREA_CUES } from "../areaCues.constants";
import { getCircleEdge } from "./getCircleEdge";
import { SectorDividers } from "./SectorDividers";
import type { AreaPaint } from "../useAreaPlan/useAreaPaint";
import type { Circle } from "./getCircleEdge";
import type { ReactNode } from "react";

/** A site's circle, and how much of it is filled on a frame. */
export type SectorProps = Circle & {
  owner: string;
  paint: AreaPaint;
  frame: number;
  /** How far each unit has come into its circle. */
  progress: readonly number[];
  /** Marks the finished disc. */
  disc?: { "data-symbol": string; "data-area": number };
};

function _getSectorPath({
  circle,
  unit,
  numUnits,
}: Readonly<{ circle: Circle; unit: number; numUnits: number }>): string {
  const { x, y, radius } = circle;
  const from = getCircleEdge({ circle, share: unit / numUnits });
  const to = getCircleEdge({ circle, share: (unit + 1) / numUnits });
  return `M${x} ${y} L${from} A${radius} ${radius} 0 0 1 ${to} Z`;
}

/**
 * A circle filled part by part, one equal part for each unit. A single unit
 * is the whole circle, which is never cut.
 */
export function SiteSectors(props: Readonly<SectorProps>): ReactNode {
  const { owner, x, y, radius, paint, frame, progress, disc } = props;
  const isWhole = frame >= AREA_CUES.discs;
  return (
    <g>
      {isWhole
        ? undefined
        : progress.map((share, unit) => {
            const mark = {
              "data-sector": `${owner}:${unit}`,
              fill: paint.disc,
              opacity: share,
            };
            return share === 0 ? null : progress.length === 1 ? (
              <circle key={unit} {...mark} cx={x} cy={y} r={radius} />
            ) : (
              <path
                key={unit}
                {...mark}
                d={_getSectorPath({
                  circle: { x, y, radius },
                  unit,
                  numUnits: progress.length,
                })}
              />
            );
          })}
      {isWhole ? (
        <circle cx={x} cy={y} r={radius} fill={paint.disc} {...disc} />
      ) : undefined}
      <SectorDividers {...props} />
    </g>
  );
}
