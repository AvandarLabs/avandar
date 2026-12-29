import { Motion } from "../../../../motion";
import type { DrillStep } from "../drillMoment/getDrillMoment";
import type { PlanBox } from "./drillPlan.types";

/** A box on its way to its next place: first to the side, then up or down. */
export function getMovedBox({
  from,
  to,
  step: { across, down },
}: Readonly<{
  from: PlanBox;
  /** None if it stays where it is. */
  to: PlanBox | undefined;
  step: Pick<DrillStep, "across" | "down">;
}>): PlanBox {
  if (!to) {
    return from;
  }
  const { mix } = Motion;
  return {
    x: mix({ t: across, from: from.x, to: to.x }),
    y: mix({ t: down, from: from.y, to: to.y }),
    width: mix({ t: across, from: from.width, to: to.width }),
    height: mix({ t: down, from: from.height, to: to.height }),
  };
}
