import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import { useLabelStacks } from "../useLabelStacks/useLabelStacks";
import { CarbonAirLabel } from "./CarbonAirLabel";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const { amounts } = CARBON_PLACES;
/** Each amount, with its name in the input and the frame it is known on. */
const AMOUNTS = [
  { part: "captured", name: "capture", cue: 0 },
  { part: "released", name: "released", cue: CARBON_CUES.arrived },
  { part: "retained", name: "retained", cue: CARBON_CUES.filled },
] as const;

/**
 * The three amounts of gas beside the inlet, the way out and the vessel. The
 * last two are only there once their pipe has arrived.
 */
export function CarbonPhysicalAmounts({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { copy } = input;
  const tonnes = getCarbonAmountsFromInput(input);
  const stacks = AMOUNTS.map(({ part, name }) => {
    const rows = [[copy[name]], [String(tonnes[part])], [copy.massUnit]];
    return { ...amounts[part], rows, width: amounts.width };
  });
  const rooms = useLabelStacks(stacks);
  return (
    <>
      <CarbonAirLabel text={copy.air} />
      {AMOUNTS.map(({ part, name, cue }, index) => {
        const { x, rows } = stacks[index];
        const fits = [
          { slotId: `copy.${name}`, fieldPath: ["copy", name] },
          { slotId: `capture.${part}TonnesCO2`, fieldPath: ["capture"] },
          { slotId: `copy.${part}MassUnit`, fieldPath: ["copy", "massUnit"] },
        ];
        return fits.map((fit, row) => {
          const label = { ...rooms[index][row], text: rows[row][0], x, fit };
          return row === 0 || frame >= cue ? (
            <LabelInRoom key={fit.slotId} {...label} />
          ) : undefined;
        });
      })}
    </>
  );
}
