import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { TABLE } from "../shelterPlaces.constants";
import { AccountRow } from "./AccountRow";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type {
  Account,
  ShelterLayout,
} from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { account: Account; input: Input; layout: ShelterLayout };

/** Each figure, and the field that it comes from. */
function _getFigures(
  input: Input,
): Record<Account, { figure: number; fit: TextFitHint }> {
  const { equivalents, shortfall, spare } = getCapacityFromFloorTiles(input);
  const people = ["registeredPeople"];
  return {
    benchmark: {
      figure: input.illustrativeAreaPerPlace,
      fit: {
        slotId: "illustrativeAreaPerPlace",
        fieldPath: ["illustrativeAreaPerPlace"],
      },
    },
    capacity: {
      figure: equivalents,
      fit: { slotId: "floorTiles", fieldPath: ["floorTiles"] },
    },
    demand: {
      figure: input.registeredPeople,
      fit: { slotId: "registeredPeople", fieldPath: people },
    },
    shortfall: {
      figure: shortfall,
      fit: { slotId: "benchmarkShortfall", fieldPath: people },
    },
    spare: {
      figure: spare,
      fit: { slotId: "benchmarkSpare", fieldPath: people },
    },
  };
}

/** One step: its figure, what it is called, and its unit if it is an area. */
export function AccountStep({
  account,
  input,
  layout,
}: Readonly<Props>): ReactNode {
  const { copy } = input;
  const { figure, fit } = _getFigures(input)[account];
  const name = {
    text: copy[account],
    fit: { slotId: `copy.${account}`, fieldPath: ["copy", account] },
  };
  const unit = {
    text: copy.areaUnit,
    fit: {
      slotId: "copy.areaUnit.benchmark",
      fieldPath: ["copy", "areaUnit"],
    },
  };
  return (
    <AccountRow
      figure={{
        figure: String(figure),
        x: TABLE.figureRight,
        anchor: "end",
        width: TABLE.figureWidth,
        fontSize: layout.figure,
        fit,
      }}
      labels={account === "benchmark" ? [name, unit] : [name]}
      words={{ ...TABLE.words, fontSize: layout.words }}
      room={layout.accountWords[account]}
    />
  );
}
