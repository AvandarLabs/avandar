import { RisingLabel } from "../SeedLabel/RisingLabel";
import { useQuietInk } from "../SeedLabel/useQuietInk";
import { SEED_ROWS } from "../SeedPlaceLabels/useSeedRows";
import type { RisingType } from "../SeedLabel/useRisingType";
import type { ReactNode } from "react";

type Props = { text: string; type: RisingType["type"] };

/** What the numbers are based on, as small print under everything else. */
export function SeedSmallPrint({ text, type }: Readonly<Props>): ReactNode {
  const { baseline, ...room } = SEED_ROWS.print;
  return (
    <RisingLabel
      {...{ text, baseline, room, type }}
      x={48}
      color={useQuietInk()}
      fit={{ slotId: "evidenceLabel", fieldPath: ["evidenceLabel"] }}
    />
  );
}
