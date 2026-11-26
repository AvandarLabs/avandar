import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AidCargoCheckedLabel } from "./AidCargoCheckedLabel";
import { CargoParcelLabels } from "./CargoParcelLabels/CargoParcelLabels";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** Carrier places and persistent ordinal parcel labels occupy fixed rails. */
export function CargoLabels({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <AidCargoCheckedLabel slotId="scenarioCaption" />
      <AidCargoCheckedLabel slotId="receivingLabel" />
      {input.carriers.map((carrier, index) => {
        return (
          <AidCargoCheckedLabel
            key={carrier.id}
            slotId={`carriers.${index}.handoffLabel`}
          />
        );
      })}
      <CargoParcelLabels input={input} accent={accent} tokens={tokens} />
    </g>
  );
}
