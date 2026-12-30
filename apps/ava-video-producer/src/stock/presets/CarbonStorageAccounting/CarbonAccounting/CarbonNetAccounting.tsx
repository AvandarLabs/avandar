import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import { useLabelStacks } from "../useLabelStacks/useLabelStacks";
import { CarbonNetBracket } from "./CarbonNetBracket";
import { CarbonNetTerm } from "./CarbonNetTerm";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

const { net: place } = CARBON_PLACES;

/**
 * The stored amount less the operations. Both operands stand there with their
 * names and units before the bracket closes on the signed result.
 */
export function CarbonNetAccounting({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { copy } = input;
  const { retained, emissions, net } = getCarbonAmountsFromInput(input);
  const [rooms] = useLabelStacks([
    {
      rows: [
        [retained, emissions, net].map(String),
        [copy.accountingUnit],
        [copy.retained, copy.operations, copy.net],
      ],
      width: place.column,
      y: place.y,
      bottom: place.bottom,
    },
  ]);
  const { operands, result, settled } = CARBON_CUES;
  const term = { rooms, copy };
  const step = { frame, step: "press" } as const;
  return (
    <>
      <CueFadeIn {...step} cue={operands} last={result}>
        <CarbonNetTerm {...term} field="retained" amount={retained} />
        <CarbonNetTerm {...term} field="operations" amount={emissions} />
      </CueFadeIn>
      <CueFadeIn {...step} cue={result} last={settled} data-net={net}>
        <CarbonNetTerm {...term} field="net" amount={net} />
        <CarbonNetBracket bottom={rooms[2].bottom} />
      </CueFadeIn>
    </>
  );
}
