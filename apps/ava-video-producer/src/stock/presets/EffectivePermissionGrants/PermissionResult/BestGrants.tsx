import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { PERMISSION_SLOTS } from "../permissionLayout.constants";
import type { PermissionPlan } from "../getPermissionPlanFromInput";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  plan: PermissionPlan;
  /** The height of the best role. */
  y: number;
  line: Omit<ComponentProps<typeof SteadyShape>, "shape">;
};

/** A circle around every one of the highest grants that count. */
export function BestGrants({
  plan: { grants },
  y,
  line,
}: Readonly<Props>): ReactNode {
  return grants.map(({ grant, x, isBest }) => {
    const r = PERMISSION_SLOTS.bestRadius;
    return isBest ? (
      <g key={grant.id} data-best-grant={grant.id}>
        <SteadyShape {...line} shape={{ kind: "circle", cx: x, cy: y, r }} />
      </g>
    ) : undefined;
  });
}
