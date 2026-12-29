import { match } from "ts-pattern";
import { Boat } from "./Boat";
import { CargoBike } from "./CargoBike";
import { Truck } from "./Truck";
import type { CarrierMode } from "../cargoStage.constants";
import type { ReactNode } from "react";

type Props = { mode: CarrierMode; accent: string };

/** Each way of transport has a shape of its own around the same deck. */
export function CargoCarrierShape({
  mode,
  accent,
}: Readonly<Props>): ReactNode {
  return match(mode)
    .with("boat", () => {
      return <Boat accent={accent} />;
    })
    .with("truck", () => {
      return <Truck accent={accent} />;
    })
    .with("cargo-bike", () => {
      return <CargoBike accent={accent} />;
    })
    .exhaustive();
}
