import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { AquiferAmount } from "../AquiferAmount";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import { getWaterHeight } from "../getWaterHeight";
import { FinalReadout } from "./FinalReadout";
import { LevelPointer } from "./LevelPointer";
import { StartLine } from "./StartLine";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferType } from "../useAquiferType";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; type: AquiferType };

const { readouts, tank } = AQUIFER_PLACES;

/**
 * The storage at the start and at the end, each with a pointer to its level.
 * The place of the end value stays open until the last water has left.
 */
export function AquiferReadouts({
  frame,
  input,
  type,
}: Readonly<Props>): ReactNode {
  const { copy, aquifer } = input;
  const storageM3 = aquifer.initialM3;
  const levelY = tank.bottom - getWaterHeight({ input, storageM3 });
  return (
    <>
      {(["initial", "final"] as const).map((owner) => {
        const { x, width } = readouts[owner];
        return (
          <LowLabel
            key={owner}
            {...{ x, width }}
            text={copy[owner]}
            y={readouts.labelY}
            bottom={readouts.labelBottom}
            type={type.label}
            fit={{ slotId: `${owner}.label`, fieldPath: ["copy", owner] }}
          />
        );
      })}
      <StartLine y={levelY} />
      <LevelPointer x={readouts.initial.pointerX} y={levelY} />
      <AquiferAmount
        {...readouts.initial}
        y={readouts.amountY}
        type={type.amount}
        unit={copy.unit}
        owner="initial"
        fieldPath={["aquifer", "initialM3"]}
        amount={String(aquifer.initialM3)}
      />
      <FinalReadout {...{ frame, input, type }} />
    </>
  );
}
