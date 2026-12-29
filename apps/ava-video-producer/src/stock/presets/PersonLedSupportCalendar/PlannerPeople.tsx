import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerArm } from "./PlannerArm";
import { useHands } from "./useHands";
import type { Visit } from "./getVisitFromInput";
import type { PlannerBox } from "./plannerPlaces";
import type { ReactNode } from "react";

type Props = {
  visit: Visit;
  place: PlannerBox;
  frame: number;
  accent: string;
};

/** The two people over the calendar, each with one arm in the lane. */
export function PlannerPeople({
  visit,
  place,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  const { participant, worker } = useHands({ visit, place, frame });
  const figure = { y: 42, size: 60, posture: "seated" } as const;
  return (
    <g>
      <PersonGlyph {...figure} x={60} role="participant" color={accent} />
      <PersonGlyph {...figure} x={900} role="worker" color={accentAlt} />
      <PlannerArm person="worker" way={worker} color={accentAlt} />
      <PlannerArm person="participant" way={participant} color={accent} />
    </g>
  );
}
