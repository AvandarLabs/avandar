import { CargoCarrierShape } from "./CargoCarrierShape/CargoCarrierShape";
import { CARRIER_Y } from "./cargoStage.constants";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  carrier: Input["carriers"][number];
  /** The middle of its deck. */
  x: number;
  accent: string;
};

/** A boat, road truck or cargo cycle with a deck for the whole load. */
export function CargoCarrier({
  carrier: { id, mode },
  x,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-carrier={id}
      data-mode={mode}
      transform={`translate(${x} ${CARRIER_Y})`}
    >
      <CargoCarrierShape mode={mode} accent={accent} />
    </g>
  );
}
