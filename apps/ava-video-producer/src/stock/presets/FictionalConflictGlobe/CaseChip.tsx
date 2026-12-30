import { CaseNumber } from "./CaseNumber";
import type { ChipSide } from "./getChipSides";
import type { GlobePlace } from "./getGlobePlaces";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  place: GlobePlace;
  side: ChipSide;
  color: string;
  /** How strongly the case is accented, from 0 to 1. */
  accent: number;
};

/** The number of a case beside its mark. */
export function CaseChip({
  id,
  place,
  side,
  index,
  color,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-chip={id}>
      <CaseNumber
        index={index}
        slot="chip"
        id={id}
        x={place.x + side.x}
        y={place.y + side.y}
        color={color}
        strokeColor={color}
        accent={accent}
      />
    </g>
  );
}
