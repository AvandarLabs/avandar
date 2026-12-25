import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROD_TIP_RADIUS } from "../coordinationPlan/coordinationPlan.constants";
import type { PersonPose } from "../coordinationMotion/coordinationPose.types";
import type { ReactNode } from "react";

type Props = Pick<PersonPose, "hand" | "bend" | "contact"> & {
  /** Who holds it, which names its parts. */
  part: "community" | "team";
  color: string;
  strokeWidth: number;
};

/** The radius of the fist around the rod. */
const FIST_RADIUS = 2.5;

/** A long, thin planning rod in a fist, with a round grip at its far end. */
export function PlanningRod({
  hand,
  bend,
  contact,
  part,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const [start, ...joints] = [hand, bend, contact].map(({ x, y }) => {
    return `${x} ${y}`;
  });
  return (
    <>
      <SteadyShape
        {...{ [`data-${part}-rod`]: true, strokeWidth }}
        shape={{ kind: "path", d: `M${start} L${joints.join(" L")}` }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        {...{ [`data-${part}-fist`]: true }}
        cx={hand.x}
        cy={hand.y}
        r={FIST_RADIUS}
        fill={color}
      />
      <circle
        {...{ [`data-${part}-hand`]: true }}
        cx={contact.x}
        cy={contact.y}
        r={ROD_TIP_RADIUS}
        fill={color}
      />
    </>
  );
}
