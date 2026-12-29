import { CargoLabel } from "../CargoText/CargoLabel";
import { ParcelLegendNumber } from "./ParcelLegendNumber";
import type { ParcelLegend } from "./useParcelLegend";
import type { ReactNode } from "react";

type Props = { legend: ParcelLegend; accent: string };

/** The name of each parcel next to the number painted on it. */
export function CargoParcelLabels({
  legend: { names, numberSize },
  accent,
}: Readonly<Props>): ReactNode {
  return names.map((name, index) => {
    return (
      <g key={name.slotId}>
        <ParcelLegendNumber
          index={index}
          y={name.y}
          fontSize={numberSize}
          accent={accent}
        />
        <CargoLabel slot={name} />
      </g>
    );
  });
}
