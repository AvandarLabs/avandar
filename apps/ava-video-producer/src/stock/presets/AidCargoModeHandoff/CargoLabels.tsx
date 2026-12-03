import { StockLabel } from "../../primitives/StockLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CARGO_HEADING_SIZE,
  CARGO_LABEL_SIZE,
} from "./AidCargoModeHandoff.constants";
import { CargoParcelLabels } from "./CargoParcelLabels/CargoParcelLabels";
import { getCargoLabelFit } from "./getCargoTextFit";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** Carrier places and persistent ordinal parcel labels occupy fixed rails. */
export function CargoLabels({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <StockLabel
        text={input.scenarioCaption}
        x={40}
        y={38}
        width={880}
        fontSize={CARGO_HEADING_SIZE}
        maxLines={2}
        fit={getCargoLabelFit("scenarioCaption", ["scenarioCaption"])}
      />
      <StockLabel
        text={input.receivingLabel}
        x={625}
        y={100}
        width={280}
        fontSize={CARGO_LABEL_SIZE}
        maxLines={3}
        fit={getCargoLabelFit("receivingLabel", ["receivingLabel"])}
      />
      {input.carriers.map((carrier, index) => {
        return (
          <StockLabel
            key={carrier.id}
            text={carrier.handoffLabel}
            x={60 + (index * 620) / (input.carriers.length - 1)}
            y={410}
            width={250}
            fontSize={CARGO_LABEL_SIZE}
            maxLines={3}
            fit={getCargoLabelFit(`carriers.${index}.handoffLabel`, [
              "carriers",
              index,
              "handoffLabel",
            ])}
          />
        );
      })}
      <CargoParcelLabels input={input} accent={accent} tokens={tokens} />
    </g>
  );
}
