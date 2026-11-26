import { SavedSeedCheckedLabel } from "../SavedSeedCheckedLabel";
import { getSeedBalanceCaptionsLayout } from "./getSeedBalanceCaptionsLayout";
import type { getSeedSceneFromFrame } from "../getSeedSceneFromFrame";
import type { Input } from "../SavedSeedSeasonReturn.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
};

const BALANCE_SLOT_IDS = [
  "balanceLabels.currentUse",
  "balanceLabels.reserved",
  "balanceLabels.storageLoss",
  "balanceLabels.sown",
] as const;

/**
 * Final accounting replaces the reserved subtotal with the unsown remainder.
 */
export function SeedBalanceCaptions(props: Readonly<Props>): ReactNode {
  const presentation = getSeedBalanceCaptionsLayout(props);

  return (
    <g>
      {presentation.names.map((name, index) => {
        return (
          <g key={index}>
            <g>
              <SavedSeedCheckedLabel
                slotId={BALANCE_SLOT_IDS[index]}
                overrideText={name}
              />
            </g>
            {props.input.showQuantities ? (
              <g>
                <SavedSeedCheckedLabel
                  slotId={`quantities.${index}`}
                  overrideText={`${presentation.values[index] / 100} ${props.input.crop.unitLabel}`}
                />
              </g>
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
