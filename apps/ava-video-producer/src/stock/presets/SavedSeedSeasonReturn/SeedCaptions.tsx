import { SeedBalanceCaptions } from "./SeedBalanceCaptions/SeedBalanceCaptions";
import { SeedCaptionGroup } from "./SeedCaptionGroup";
import type { SlotWitness } from "../../textFit/measureSlotForPaint";
import type { getSeedSceneFromFrame } from "./getSeedSceneFromFrame";
import type { Input } from "./SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
};

function _getSeasonCaption({
  input,
  frame,
}: Readonly<Props>): Parameters<
  typeof SeedCaptionGroup
>[0]["captions"][number] {
  const seasonKeys = ["harvestLabel", "storageLabel", "plantingLabel"] as const;
  const witnesses = seasonKeys.map((key): SlotWitness => {
    return {
      text: input.seasons[key],
      slotId: `seasons.${key}`,
      fieldPath: ["seasons", key],
    };
  });
  const { text, ...fit } = witnesses[frame < 49 ? 0 : frame < 101 ? 1 : 2];
  return { label: [text, 48, 204, 864, 16, 2], fit, witnesses };
}

/**
 * Authored factual status and choice stay visible across the seasonal interval.
 */
export function SeedCaptions(props: Readonly<Props>): ReactNode {
  const { input, scene, frame } = props;
  return (
    <g>
      <SeedCaptionGroup
        captions={[
          {
            label: [input.evidenceLabel, 48, 40, 864, 14, 2],
            fit: { slotId: "evidenceLabel", fieldPath: ["evidenceLabel"] },
          },
          {
            label: [input.crop.label, 48, 85, 350, 16, 3],
            fit: { slotId: "crop.label", fieldPath: ["crop", "label"] },
          },
          {
            label: [input.crop.unitLabel, 445, 85, 180, 14, 3],
            fit: { slotId: "crop.unitLabel", fieldPath: ["crop", "unitLabel"] },
          },
          {
            label: [input.cultivator.label, 635, 85, 277, 14, 3],
            fit: {
              slotId: "cultivator.label",
              fieldPath: ["cultivator", "label"],
            },
          },
          {
            label: [input.cultivator.choiceLabel, 48, 151, 864, 16, 2],
            fit: {
              slotId: "cultivator.choiceLabel",
              fieldPath: ["cultivator", "choiceLabel"],
            },
          },
          _getSeasonCaption(props),
        ]}
      />
      <SeedBalanceCaptions input={input} scene={scene} frame={frame} />
    </g>
  );
}
