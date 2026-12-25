import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";

type Options = Readonly<{ from: StagePoint; to: StagePoint; share: number }>;

/** Finds the point a share of the way between two others. */
export function getMixedPoint({ from, to, share }: Options): StagePoint {
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}
