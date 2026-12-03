import { StockLabel } from "../../../primitives/StockLabel";
import { CARGO_LABEL_SIZE } from "../AidCargoModeHandoff.constants";
import { getCargoLabelFit } from "../getCargoTextFit";
import { CargoParcelLegendOrdinal } from "./CargoParcelLegendOrdinal";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders each parcel's legend numeral and label under the track. */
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
                <StockLabel
                  text={parcel.label}
                  x={65 + index * 230}
                  y={505}
                  width={195}
                  fontSize={CARGO_LABEL_SIZE}
                  maxLines={4}
                  fit={getCargoLabelFit(`parcels.${index}.label`, [
                    "parcels",
                    index,
                    "label",
                  ])}
                />
              </g>
            );
          })
        : undefined}
    </>
  );
}
