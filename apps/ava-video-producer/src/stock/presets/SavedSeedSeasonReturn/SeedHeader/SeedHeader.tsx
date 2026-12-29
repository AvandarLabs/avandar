import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SEED_CUES } from "../seedCues.constants";
import { SeedCrop } from "./SeedCrop";
import { HEADER_ROOM, HEADER_TOP, useHeaderRows } from "./useHeaderRows";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { ReactNode } from "react";

type Props = { accent: string; frame: number; input: Input };

const X = 48;

function _getSeasonKey(frame: number): keyof Input["seasons"] {
  return frame < SEED_CUES.storage
    ? "harvestLabel"
    : frame < SEED_CUES.planting
      ? "storageLabel"
      : "plantingLabel";
}

/**
 * When it is, who decides, and what they decide, which is only said once it
 * is done. The crop stands beside them.
 */
export function SeedHeader({
  accent,
  frame,
  input: { crop, cultivator, seasons },
}: Readonly<Props>): ReactNode {
  const seasonKey = _getSeasonKey(frame);
  const labels = [
    { text: seasons[seasonKey], path: ["seasons", seasonKey] },
    { text: cultivator.label, path: ["cultivator", "label"] },
    { text: cultivator.choiceLabel, path: ["cultivator", "choiceLabel"] },
  ];
  const numShown = frame < SEED_CUES.split ? 2 : 3;
  const rows = useHeaderRows({ cultivator, seasons });
  return (
    <>
      {labels.slice(0, numShown).map(({ text, path }, index) => {
        const { fontSize, y } = rows[index];
        return (
          <LabelInRoom
            key={path.join(".")}
            {...HEADER_ROOM}
            {...{ text, fontSize, y }}
            x={X}
            fit={{ slotId: path.join("."), fieldPath: path }}
          />
        );
      })}
      <SeedCrop
        {...{ accent, crop }}
        y={HEADER_TOP}
        bottom={HEADER_ROOM.bottom}
      />
    </>
  );
}
