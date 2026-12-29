import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { EmissionRibbon } from "./EmissionRibbon";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { LabelStackRoom } from "../useLabelStacks/getLabelStackRooms";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  rooms: Record<"name" | "amount" | "unit", LabelStackRoom>;
};

const NAME_X = CARBON_PLACES.account.x;
const AMOUNT_X = NAME_X + 190;

/** One operation: its name, a line for its size, and then its amount. */
export function OperatingEmissionRow({
  input: { operatingEmissions, copy },
  input,
  index,
  frame,
  rooms,
}: Readonly<Props>): ReactNode {
  const { label, tonnesCO2e } = operatingEmissions[index];
  const slot = `operatingEmissions.${index}`;
  const getFit = (field: "label" | "tonnesCO2e") => {
    return {
      slotId: `${slot}.${field}`,
      fieldPath: ["operatingEmissions", index, field],
    };
  };
  const { rows, operands } = CARBON_CUES;
  return (
    <g>
      <LabelInRoom
        {...rooms.name}
        text={label}
        x={NAME_X}
        fit={getFit("label")}
      />
      <EmissionRibbon {...{ input, index, frame }} />
      <CueFadeIn frame={frame} cue={rows} last={operands} step="press">
        <LabelInRoom
          {...rooms.amount}
          text={String(tonnesCO2e)}
          x={AMOUNT_X}
          fit={getFit("tonnesCO2e")}
        />
        <LabelInRoom
          {...rooms.unit}
          text={copy.accountingUnit}
          x={AMOUNT_X}
          fit={{
            slotId: `${slot}.unit`,
            fieldPath: ["copy", "accountingUnit"],
          }}
        />
      </CueFadeIn>
    </g>
  );
}
