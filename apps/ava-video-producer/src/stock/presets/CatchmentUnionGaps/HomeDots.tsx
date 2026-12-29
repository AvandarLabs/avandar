import { BADGE } from "./catchmentPlaces.constants";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

/** The homes themselves, over the lines that lead to their numbers. */
export function HomeDots({
  homes,
  points,
  fill,
}: Readonly<{
  homes: readonly Home[];
  points: ReadonlyArray<{ x: number; y: number }>;
  fill: string;
}>): ReactNode {
  return homes.map(({ id }, index) => {
    const { x, y } = points[index];
    return (
      <circle
        key={id}
        data-home-anchor={id}
        cx={x}
        cy={y}
        r={BADGE.dot}
        fill={fill}
      />
    );
  });
}
