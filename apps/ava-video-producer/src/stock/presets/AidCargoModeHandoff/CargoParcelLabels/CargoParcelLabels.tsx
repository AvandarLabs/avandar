import { AidCargoCheckedLabel } from "../AidCargoCheckedLabel";
import { CargoParcelLegendOrdinal } from "./CargoParcelLegendOrdinal";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the label label with authored geometry. */
export function CargoParcelLabels({
  input,
  accent,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.showParcelLabels
        ? input.parcels.map((parcel, index) => {
            return (
              <g key={parcel.id}>
                <CargoParcelLegendOrdinal
                  index={index}
                  accent={accent}
                  tokens={tokens}
                />
                <AidCargoCheckedLabel slotId={`parcels.${index}.label`} />
              </g>
            );
          })
        : undefined}
    </>
  );
}
