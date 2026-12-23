import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoParcelLabels } from "./CargoParcelLabels/CargoParcelLabels";
import type { Input } from "./AidCargoModeHandoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
function CarrierLabels({
  carriers,
}: Readonly<Pick<Input, "carriers">>): ReactNode {
  return carriers.map((carrier, index) => {
    return (
      <FitText
        key={carrier.id}
        text={carrier.handoffLabel}
        fit={{
          slotId: `carriers.${index}.handoffLabel`,
          fieldPath: ["carriers", index, "handoffLabel"],
        }}
        x={60 + (index * 620) / (carriers.length - 1)}
        y={410}
        width={250}
        fontSize={14}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
    );
  });
}

/** Carrier places and persistent ordinal parcel labels occupy fixed rails. */
export function CargoLabels({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <FitText
        text={input.scenarioCaption}
        fit={{ slotId: "scenarioCaption", fieldPath: ["scenarioCaption"] }}
        x={40}
        y={38}
        width={880}
        fontSize={16}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
      />
      <FitText
        text={input.receivingLabel}
        fit={{ slotId: "receivingLabel", fieldPath: ["receivingLabel"] }}
        x={625}
        y={100}
        width={280}
        fontSize={14}
        maxLines={3}
        normalizeWhitespace
        breakLongWords
      />
      <CarrierLabels carriers={input.carriers} />
      <CargoParcelLabels {...{ input, accent, tokens }} />
    </g>
  );
}
