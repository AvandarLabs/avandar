import type { StagePoint } from "./coordinationPlan.types";

/** Turns a place's authored position into its spot on the drawn table. */
export function getPlaceCenter({ x, y }: Readonly<StagePoint>): StagePoint {
  return { x: 340 + x * 270, y: 160 + y * 280 };
}
