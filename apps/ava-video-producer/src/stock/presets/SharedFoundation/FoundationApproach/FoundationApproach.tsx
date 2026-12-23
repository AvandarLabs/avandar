import { CARD_LIFT } from "../foundationGeometry";
import { ApproachFrameAndLabel } from "./ApproachFrameAndLabel";
import type { Input } from "../SharedFoundation.schema";
import type { FoundationPhases } from "../useFoundationPhases";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  approach: Input["approaches"][number];
  index: number;
  showTrait: boolean;
  phases: FoundationPhases;
};

/** How far under its place a card comes in. */
const ENTRANCE_DISTANCE = 12;

/** One approach's card, which keeps its name and trait on its way up. */
export function FoundationApproach({
  accent,
  approach,
  index,
  showTrait,
  phases,
}: Readonly<Props>): ReactNode {
  const arrival = phases.arrivals[index];
  const offsetY = ENTRANCE_DISTANCE * (1 - arrival) - CARD_LIFT * phases.lift;
  return (
    <g
      data-approach={approach.id}
      opacity={arrival}
      transform={`translate(0 ${offsetY})`}
    >
      <ApproachFrameAndLabel
        {...{ accent, approach, index, offsetY }}
        traitOpacity={showTrait ? 1 : 1 - phases.traitExit}
      />
    </g>
  );
}
