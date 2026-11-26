import { SavedSeedCheckedLabel } from "./SavedSeedCheckedLabel";
import { SeedBalanceCaptions } from "./SeedBalanceCaptions/SeedBalanceCaptions";
import type { getSeedSceneFromFrame } from "./getSeedSceneFromFrame";
import type { Input } from "./SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
};
/**
 * Authored factual status and choice stay visible across the seasonal interval.
 */
export function SeedCaptions({
  input,
  scene,
  frame,
}: Readonly<Props>): ReactNode {
  const season =
    frame < 49
      ? input.seasons.harvestLabel
      : frame < 101
        ? input.seasons.storageLabel
        : input.seasons.plantingLabel;
  return (
    <g>
      <g>
        <SavedSeedCheckedLabel slotId="evidenceLabel" />
        <SavedSeedCheckedLabel slotId="crop.label" />
        <SavedSeedCheckedLabel slotId="crop.unitLabel" />
        <SavedSeedCheckedLabel slotId="cultivator.label" />
        <SavedSeedCheckedLabel slotId="cultivator.choiceLabel" />
        <SavedSeedCheckedLabel
          slotId="seasons.harvestLabel"
          overrideText={season}
        />
      </g>
      <SeedBalanceCaptions input={input} scene={scene} frame={frame} />
    </g>
  );
}
