import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import { CarrierWheel } from "./CarrierWheel";
import type { ReactNode } from "react";

const BED = "M-97 -15 H97 V10 H-97 Z";
/** From the bed to the front wheel, with a saddle and a handlebar. */
const FRAME =
  "M97 10 L112 -22 L124 27 M97 10 H119 M105 -22 H117 M121 -29 L124 27 M114 -31 H128";

type Props = { accent: string };

/** A cargo cycle: a low bed for the whole load, pulled by a bicycle. */
export function CargoBike({ accent }: Readonly<Props>): ReactNode {
  const { surface } = useCargoFaces();
  return (
    <>
      <CargoShape
        part="carrier"
        shape={{ kind: "path", d: BED }}
        fill={surface}
        color={accent}
      />
      <CarrierWheel cx={-70} accent={accent} />
      <CarrierWheel cx={124} accent={accent} />
      <CargoShape
        part="carrier"
        shape={{ kind: "path", d: FRAME }}
        color={accent}
      />
    </>
  );
}
