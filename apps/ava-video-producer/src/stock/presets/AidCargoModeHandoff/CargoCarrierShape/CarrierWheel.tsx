import { CargoShape } from "../cargoLook/CargoShape";
import { useCargoFaces } from "../cargoLook/useCargoFaces";
import type { ReactNode } from "react";

type Props = {
  /** From the middle of the carrier's deck to the axle. */
  cx: number;
  accent: string;
};

/** A road wheel. It reaches down to the line that carriers drive on. */
export function CarrierWheel({ cx, accent }: Readonly<Props>): ReactNode {
  const { ground } = useCargoFaces();
  return (
    <CargoShape
      part="wheel"
      shape={{ kind: "circle", cx, cy: 27, r: 18 }}
      fill={ground}
      color={accent}
    />
  );
}
