import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlanningRod } from "./PlanningRod";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { PersonPose } from "../coordinationMotion/coordinationPose.types";
import type { ReactNode } from "react";

type Props = {
  /** Who it is, which also names the parts that are painted here. */
  part: "community" | "team";
  role: "facilitator" | "worker";
  pose: PersonPose;
  color: string;
  lines: CoordinationLook["lines"];
};

/** The size both people are drawn at. */
const PERSON_SIZE = 40;

/**
 * Someone at the near edge who works on the table with a long, thin planning
 * rod. A bare arm would have to be many times as long as the person is tall to
 * reach a far place. The left arm holds the rod, so the glyph leaves it out.
 */
export function RodHolder({
  part,
  role,
  pose: { shoulder, ...rod },
  color,
  lines,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const arm = getArmPathFromShoulder({
    shoulder,
    hand: rod.hand,
    size: PERSON_SIZE,
    side: "left",
  });
  return (
    <>
      <PersonGlyph
        {...shoulder}
        {...{ role, color }}
        size={PERSON_SIZE}
        omittedArms="left"
      />
      <SteadyShape
        {...{ [`data-${part}-arm`]: true }}
        shape={{ kind: "path", d: arm }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={lines.arm}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <PlanningRod {...{ ...rod, part, color }} strokeWidth={lines.rod} />
    </>
  );
}
