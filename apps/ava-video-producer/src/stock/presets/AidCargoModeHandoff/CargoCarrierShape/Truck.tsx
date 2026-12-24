import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import { CarrierWheel } from "./CarrierWheel";
import type { ReactNode } from "react";

const BODY = "M-97 -15 H97 V-38 H120 L138 -15 V14 H-97 Z";
const WINDOW = "M104 -31 H117 L128 -15 H104 Z";

type Props = { accent: string };

/** A road truck: a flat bed for the whole load behind its cab. */
export function Truck({ accent }: Readonly<Props>): ReactNode {
  const { surface } = useCargoFaces();
  return (
    <>
      <CargoShape
        part="carrier"
        shape={{ kind: "path", d: BODY }}
        fill={surface}
        color={accent}
      />
      <CargoShape
        part="wheel"
        shape={{ kind: "path", d: WINDOW }}
        color={accent}
      />
      <CarrierWheel cx={-66} accent={accent} />
      <CarrierWheel cx={104} accent={accent} />
    </>
  );
}
