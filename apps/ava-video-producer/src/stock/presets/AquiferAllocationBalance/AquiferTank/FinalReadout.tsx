import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { AquiferAmount } from "../AquiferAmount";
import { AQUIFER_CUES } from "../aquiferCues.constants";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import { getDecimalSum } from "../getDecimalSum";
import { getWaterHeight } from "../getWaterHeight";
import { FinalSlot } from "./FinalSlot";
import { LevelPointer } from "./LevelPointer";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferType } from "../useAquiferType";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; type: AquiferType };

const { readouts, tank } = AQUIFER_PLACES;

/** The storage that is left when every listed flow has crossed the border. */
function _getFinalStorage({ aquifer, flows }: Readonly<Input>): number {
  return getDecimalSum([
    aquifer.initialM3,
    flows.rechargeM3,
    -flows.naturalOutflowM3,
    -flows.approvedWithdrawalM3,
  ]);
}

/** The storage at the end, or its open place until the last water has left. */
export function FinalReadout({
  frame,
  input,
  type,
}: Readonly<Props>): ReactNode {
  const { closed, settled } = AQUIFER_CUES;
  const storageM3 = _getFinalStorage(input);
  const levelY = tank.bottom - getWaterHeight({ input, storageM3 });
  return (
    <>
      {frame < closed ? <FinalSlot /> : undefined}
      <CueFadeIn {...{ frame }} cue={closed} last={settled} step="reveal">
        <LevelPointer x={readouts.final.pointerX} y={levelY} />
        <AquiferAmount
          {...readouts.final}
          y={readouts.amountY}
          type={type.amount}
          unit={input.copy.unit}
          owner="final"
          fieldPath={["flows"]}
          amount={String(storageM3)}
        />
      </CueFadeIn>
    </>
  );
}
