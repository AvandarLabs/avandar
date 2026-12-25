import type { StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** Evenly spaced points, at least two. */
  path: readonly StagePoint[];

  /** How much of the path is done, from 0 to 1. */
  progress: number;
}>;

/** Finds the point a share of the way along an evenly spaced path. */
export function getPointOnPath({ path, progress }: Options): StagePoint {
  const place = progress * (path.length - 1);
  const index = Math.min(path.length - 2, Math.max(0, Math.floor(place)));
  const [from, to] = [path[index], path[index + 1]];
  const share = place - index;
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}
